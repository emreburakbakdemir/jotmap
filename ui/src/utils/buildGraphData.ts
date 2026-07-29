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
  unconnectedGridColumns?: number;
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
  const { topology, search, visibleTypes, visibleStatuses, unconnectedGridColumns = 6 } = opts;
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

  // Instances not reachable from any load balancer / backend service /
  // instance group (e.g. standalone VMs) are still shown, as loose nodes.
  const unconnectedIds = new Set<string>();
  if (visibleTypes.instance) {
    for (const vm of topology.instances) {
      const vmId = `vm-${vm.name}`;
      if (seenNodes.has(vmId)) continue;
      if (!visibleStatuses[vm.status as keyof typeof visibleStatuses]) continue;
      if (!vmMatches(vm)) continue;

      addNode(vmId, 'instance', { ...vm, unconnected: true });
      unconnectedIds.add(vmId);
    }
  }

  // Run dagre layout on the connected graph only; isolated nodes have no
  // edges to derive a rank from, so dagre would otherwise stack them all
  // at rank 0 instead of alongside the instances they sit next to.
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: DAGRE_CONFIG.rankdir,
    nodesep: DAGRE_CONFIG.nodesep,
    ranksep: DAGRE_CONFIG.ranksep,
  });

  const connectedNodes = nodes.filter(n => !unconnectedIds.has(n.id));

  // Resource type determines depth, not edge distance. Without this dagre
  // ranks purely by path length, so a load balancer with no backend services
  // lands at the same depth as an instance three hops down another chain.
  const rankByType: Record<string, number> = {
    lb: 0, backendService: 1, instanceGroup: 2, instance: 3,
  };

  // Tiers are compacted per connected component, so a chain that skips a tier
  // closes the gap instead of leaving an empty band: an LB wired straight to
  // instances sits directly above them, while a full four-tier chain elsewhere
  // in the graph keeps all four of its levels.
  const adjacency = new Map<string, string[]>();
  for (const node of connectedNodes) adjacency.set(node.id, []);
  for (const edge of edges) {
    adjacency.get(edge.source)?.push(edge.target);
    adjacency.get(edge.target)?.push(edge.source);
  }

  const componentOf = new Map<string, number>();
  const components: string[][] = [];
  for (const node of connectedNodes) {
    if (componentOf.has(node.id)) continue;
    const members: string[] = [];
    const queue = [node.id];
    componentOf.set(node.id, components.length);
    while (queue.length > 0) {
      const current = queue.pop()!;
      members.push(current);
      for (const neighbor of adjacency.get(current) ?? []) {
        if (componentOf.has(neighbor)) continue;
        componentOf.set(neighbor, components.length);
        queue.push(neighbor);
      }
    }
    components.push(members);
  }

  const nodeById = new Map(connectedNodes.map(n => [n.id, n]));
  // Per component, map the tiers actually present onto consecutive levels.
  const compactedRank = components.map(members => {
    const present = new Set<number>();
    for (const id of members) {
      const type = nodeById.get(id)?.type as string;
      if (type in rankByType) present.add(rankByType[type]);
    }
    const ordered = [...present].sort((a, b) => a - b);
    return new Map(ordered.map((tier, index) => [tier, index]));
  });

  for (const node of connectedNodes) {
    const dims = NODE_DIMENSIONS[node.type as keyof typeof NODE_DIMENSIONS];
    const tier = rankByType[node.type as string];
    const componentIndex = componentOf.get(node.id);
    const rank = tier !== undefined && componentIndex !== undefined
      ? compactedRank[componentIndex].get(tier)
      : undefined;
    // Health checks hang off backend services and have no fixed tier, so they
    // keep dagre's inferred rank rather than being pinned to a level.
    g.setNode(node.id, rank !== undefined
      ? { width: dims.width, height: dims.height, rank }
      : { width: dims.width, height: dims.height });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  let maxInstanceTop = 0;
  let maxInstanceRight = 0;
  let hasConnectedInstance = false;
  let graphLeft = Infinity;
  let graphBottom = -Infinity;
  for (const node of connectedNodes) {
    const pos = g.node(node.id);
    const dims = NODE_DIMENSIONS[node.type as keyof typeof NODE_DIMENSIONS];
    const x = pos.x - dims.width / 2;
    const y = pos.y - dims.height / 2;
    node.position = { x, y };
    graphLeft = Math.min(graphLeft, x);
    graphBottom = Math.max(graphBottom, y + dims.height);
    if (node.type === 'instance') {
      hasConnectedInstance = true;
      maxInstanceTop = Math.max(maxInstanceTop, y);
      maxInstanceRight = Math.max(maxInstanceRight, x + dims.width);
    }
  }

  // Place unconnected instances beside the connected instances, on the same
  // row, wrapping into further rows below as needed. When the connected graph
  // has no instances to sit beside (a load balancer whose backend service has
  // no backends, say) the grid goes underneath the whole graph instead —
  // anchoring it at the origin would drop it on top of the upper tiers.
  if (unconnectedIds.size > 0) {
    const dims = NODE_DIMENSIONS.instance;
    const hasConnectedGraph = connectedNodes.length > 0;
    let rowStartX = 0;
    let rowY = 0;
    if (hasConnectedInstance) {
      rowStartX = maxInstanceRight + DAGRE_CONFIG.nodesep;
      rowY = maxInstanceTop;
    } else if (hasConnectedGraph) {
      rowStartX = graphLeft;
      rowY = graphBottom + DAGRE_CONFIG.ranksep;
    }
    const maxPerRow = Math.max(1, unconnectedGridColumns);
    let cursorX = rowStartX;
    let cursorY = rowY;
    let countInRow = 0;
    for (const node of nodes) {
      if (!unconnectedIds.has(node.id)) continue;
      if (countInRow >= maxPerRow) {
        cursorX = rowStartX;
        cursorY += dims.height + DAGRE_CONFIG.nodesep;
        countInRow = 0;
      }
      node.position = { x: cursorX, y: cursorY };
      cursorX += dims.width + DAGRE_CONFIG.nodesep;
      countInRow += 1;
    }
  }

  return { nodes, edges };
}
