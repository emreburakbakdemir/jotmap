import type { Node, Edge } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import type {
  Topology, Instance, HealthCheck, EmbeddedInstanceGroup, EmbeddedBackendService,
} from '../types/topology';
import type { VisibleTypes, VisibleStatuses } from '../components/Sidebar';
import type { ResourceType } from '../components/DetailPanel';
import { NODE_DIMENSIONS, DAGRE_CONFIG, EDGE_STYLES } from './constants';
import { deepMatches, deepMatchesExcept, normalizeSearch } from './searchMatch';

export interface BuildGraphOptions {
  topology: Topology;
  search: string;
  visibleTypes: VisibleTypes;
  visibleStatuses: VisibleStatuses;
}

function makeEdge(
  source: string,
  target: string,
  type: keyof typeof EDGE_STYLES,
): Edge {
  const style = EDGE_STYLES[type];
  return {
    id: `${source}->${target}`,
    source,
    target,
    style: {
      stroke: style.stroke,
      strokeWidth: style.strokeWidth,
      ...('strokeDasharray' in style ? { strokeDasharray: style.strokeDasharray } : {}),
    },
    animated: false,
  };
}

export function buildGraphData(opts: BuildGraphOptions): { nodes: Node[]; edges: Edge[] } {
  const { topology, search, visibleTypes, visibleStatuses } = opts;
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const seenNodes = new Set<string>();
  const seenEdges = new Set<string>();

  function addNode(id: string, type: ResourceType, data: Record<string, unknown>) {
    if (seenNodes.has(id)) return;
    seenNodes.add(id);
    const dims = NODE_DIMENSIONS[type as keyof typeof NODE_DIMENSIONS];
    nodes.push({
      id,
      type,
      position: { x: 0, y: 0 },
      data: { ...data, resourceType: type },
      width: dims.width,
      height: dims.height,
    });
  }

  function addEdge(source: string, target: string, type: keyof typeof EDGE_STYLES) {
    const edgeId = `${source}->${target}`;
    if (seenEdges.has(edgeId)) return;
    seenEdges.add(edgeId);
    edges.push(makeEdge(source, target, type));
  }

  // Search matches any field of a resource, including the ones nested inside
  // it (an instance's firewall rules, its network tags, its initx run steps),
  // so a rule name typed into the box surfaces every instance it governs.
  const needle = normalizeSearch(search);
  const vmMatches = (vm: Instance) => deepMatches(vm, needle);
  const hcMatches = (hc: HealthCheck) => deepMatches(hc, needle);
  const igMatches = (ig: EmbeddedInstanceGroup) =>
    deepMatchesExcept(ig, needle, ['instances']) || ig.instances.some(vmMatches);
  const bsMatches = (bs: EmbeddedBackendService) =>
    deepMatchesExcept(bs, needle, ['backends', 'health_checks']) ||
    bs.health_checks.some(hcMatches) ||
    bs.backends.some(be => igMatches(be.group));

  for (const lb of topology.load_balancers) {
    if (!visibleTypes.lb) continue;
    const lbSelfMatch = deepMatchesExcept(lb, needle, ['backend_services']);
    if (!lbSelfMatch && !lb.backend_services.some(bsMatches)) continue;

    const lbId = `lb-${lb.name}`;
    addNode(lbId, 'lb', { ...lb });

    for (const bs of lb.backend_services) {
      if (!visibleTypes.backendService) continue;
      // A resource stays visible when an ancestor matched (it is part of that
      // match's context) or when it matches on its own account.
      if (!lbSelfMatch && !bsMatches(bs)) continue;
      const bsSelfMatch = lbSelfMatch || deepMatchesExcept(bs, needle, ['backends', 'health_checks']);

      const bsId = `bs-${bs.name}`;
      addNode(bsId, 'backendService', { ...bs });
      addEdge(lbId, bsId, 'lb-bs');

      // Health checks
      for (const hc of bs.health_checks) {
        if (!visibleTypes.healthCheck) continue;
        if (!bsSelfMatch && !hcMatches(hc)) continue;

        const hcId = `hc-${hc.name}`;
        addNode(hcId, 'healthCheck', { ...hc });
        addEdge(bsId, hcId, 'bs-hc');
      }

      // Instance groups
      for (const be of bs.backends) {
        const ig = be.group;
        if (!visibleTypes.instanceGroup) continue;
        if (!bsSelfMatch && !igMatches(ig)) continue;
        const igSelfMatch = bsSelfMatch || deepMatchesExcept(ig, needle, ['instances']);

        const igId = `ig-${ig.name}`;
        addNode(igId, 'instanceGroup', { ...ig });
        addEdge(bsId, igId, 'bs-ig');

        // Instances
        for (const vm of ig.instances) {
          if (!visibleTypes.instance) continue;
          if (!visibleStatuses[vm.status as keyof typeof visibleStatuses]) continue;
          if (!igSelfMatch && !vmMatches(vm)) continue;

          const vmId = `vm-${vm.name}`;
          addNode(vmId, 'instance', { ...vm });
          addEdge(igId, vmId, 'ig-vm');
        }
      }
    }
  }

  // Run dagre layout
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: DAGRE_CONFIG.rankdir,
    nodesep: DAGRE_CONFIG.nodesep,
    ranksep: DAGRE_CONFIG.ranksep,
  });

  for (const node of nodes) {
    const dims = NODE_DIMENSIONS[node.type as keyof typeof NODE_DIMENSIONS];
    g.setNode(node.id, { width: dims.width, height: dims.height });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  for (const node of nodes) {
    const pos = g.node(node.id);
    const dims = NODE_DIMENSIONS[node.type as keyof typeof NODE_DIMENSIONS];
    node.position = {
      x: pos.x - dims.width / 2,
      y: pos.y - dims.height / 2,
    };
  }

  return { nodes, edges };
}
