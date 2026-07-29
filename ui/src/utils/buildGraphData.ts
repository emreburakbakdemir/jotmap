import type { Node, Edge } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import type {
  Topology, Instance, HealthCheck, EmbeddedInstanceGroup, EmbeddedBackendService,
} from '../types/topology';
import type { VisibleTypes } from '../components/Sidebar';
import type { ResourceType } from '../components/DetailPanel';
import { type VisibleStatuses, isStatusVisible } from './instanceStatus';
import {
  NODE_DIMENSIONS, DAGRE_CONFIG, EDGE_STYLES,
  STATUS_GROUP_HEADER_HEIGHT, STATUS_GROUP_HEADER_GAP, STATUS_GROUP_GAP,
} from './constants';
import { deepMatches, deepMatchesExcept, normalizeSearch } from './searchMatch';

export interface BuildGraphOptions {
  topology: Topology;
  search: string;
  visibleTypes: VisibleTypes;
  visibleStatuses: VisibleStatuses;
  // 'auto' derives the column count from the connected graph's width.
  unconnectedGridColumns?: number | 'auto';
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

export function buildGraphData(
  opts: BuildGraphOptions,
): { nodes: Node[]; edges: Edge[]; resolvedColumns: number } {
  const { topology, search, visibleTypes, visibleStatuses, unconnectedGridColumns = 'auto' } = opts;
  const nodes: Node[] = [];
  // Labels for the unconnected status blocks. Held apart from `nodes` so they
  // never reach dagre or the component walk, then prepended on return so they
  // paint behind the instance cards they sit above.
  const headerNodes: Node[] = [];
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
          if (!isStatusVisible(vm.status, visibleStatuses)) continue;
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
      if (!isStatusVisible(vm.status, visibleStatuses)) continue;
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

  let graphLeft = Infinity;
  let graphRight = -Infinity;
  let graphBottom = -Infinity;
  for (const node of connectedNodes) {
    const pos = g.node(node.id);
    const dims = NODE_DIMENSIONS[node.type as keyof typeof NODE_DIMENSIONS];
    const x = pos.x - dims.width / 2;
    const y = pos.y - dims.height / 2;
    node.position = { x, y };
    graphLeft = Math.min(graphLeft, x);
    graphRight = Math.max(graphRight, x + dims.width);
    graphBottom = Math.max(graphBottom, y + dims.height);
  }

  // Columns actually used, so the UI can show what 'auto' worked out to.
  let resolvedColumns = 0;

  // Unconnected instances sit below the connected graph, split into one block
  // per status. A single flat grid of a few hundred VMs is a wall; grouping by
  // status turns it into a handful of labelled clusters that can be scanned.
  if (unconnectedIds.size > 0) {
    const dims = NODE_DIMENSIONS.instance;
    const stepX = dims.width + DAGRE_CONFIG.nodesep;
    const stepY = dims.height + DAGRE_CONFIG.nodesep;
    const hasConnectedGraph = connectedNodes.length > 0;

    // A roughly square block scans better than a long row or a long column,
    // but it must not end up narrower than the graph it sits under, or a wide
    // tree leaves the block as a skinny stack in its corner. The graph's width
    // is therefore a floor only, never a target: widening to match it is an
    // improvement, while narrowing to match a lone LB chain would force a
    // 1-wide column.
    const squarish = Math.ceil(Math.sqrt(unconnectedIds.size));
    const graphColumns = hasConnectedGraph && graphRight > graphLeft
      ? Math.round((graphRight - graphLeft) / stepX)
      : 0;
    const autoColumns = Math.max(1, squarish, graphColumns);
    const maxPerRow = unconnectedGridColumns === 'auto'
      ? Math.min(autoColumns, unconnectedIds.size)
      : Math.max(1, unconnectedGridColumns);
    resolvedColumns = maxPerRow;

    const originX = hasConnectedGraph ? graphLeft : 0;
    const originY = hasConnectedGraph ? graphBottom + DAGRE_CONFIG.ranksep : 0;

    // Group in first-seen order, which follows the topology's own instance
    // order rather than an arbitrary sort.
    const byStatus = new Map<string, Node[]>();
    for (const node of nodes) {
      if (!unconnectedIds.has(node.id)) continue;
      const status = String(node.data.status ?? 'UNKNOWN');
      const bucket = byStatus.get(status);
      if (bucket) bucket.push(node);
      else byStatus.set(status, [node]);
    }

    let cursorY = originY;
    for (const [status, members] of byStatus) {
      headerNodes.push({
        id: `status-header-${status}`,
        type: 'statusGroup',
        position: { x: originX, y: cursorY },
        data: { status, count: members.length, resourceType: 'statusGroup' },
        width: Math.min(members.length, maxPerRow) * stepX - DAGRE_CONFIG.nodesep,
        height: STATUS_GROUP_HEADER_HEIGHT,
        draggable: false,
        selectable: false,
      });
      cursorY += STATUS_GROUP_HEADER_HEIGHT + STATUS_GROUP_HEADER_GAP;

      members.forEach((node, index) => {
        const column = index % maxPerRow;
        const row = Math.floor(index / maxPerRow);
        node.position = { x: originX + column * stepX, y: cursorY + row * stepY };
      });

      const rows = Math.ceil(members.length / maxPerRow);
      cursorY += rows * stepY + STATUS_GROUP_GAP;
    }
  }

  return { nodes: [...headerNodes, ...nodes], edges, resolvedColumns };
}
