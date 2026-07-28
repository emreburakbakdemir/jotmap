import type { Node, Edge } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import type { InitxTopology, PkgxConfig } from '../types/initx';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';
import type { ResourceType } from '../components/DetailPanel';
import { INITX_NODE_DIMENSIONS, INITX_EDGE_STYLES } from './constants';
import { deepMatches, normalizeSearch } from './searchMatch';

export interface BuildInitxGraphOptions {
  topology: InitxTopology;
  search: string;
  visibleTypes: InitxVisibleTypes;
}

function makeEdge(
  source: string,
  target: string,
  type: keyof typeof INITX_EDGE_STYLES,
): Edge {
  const style = INITX_EDGE_STYLES[type];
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

export function buildInitxGraph(opts: BuildInitxGraphOptions): { nodes: Node[]; edges: Edge[] } {
  const { topology, visibleTypes } = opts;
  // Search covers every field of a rule or config — apt packages, mod
  // versions, users, paths, run steps — not just the resource's name.
  const lowerSearch = normalizeSearch(opts.search);
  const hit = (resource: unknown) => deepMatches(resource, lowerSearch);
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const seenNodes = new Set<string>();
  const seenEdges = new Set<string>();

  function addNode(id: string, type: ResourceType, data: Record<string, unknown>) {
    if (seenNodes.has(id)) return;
    seenNodes.add(id);
    const dims = INITX_NODE_DIMENSIONS[type as keyof typeof INITX_NODE_DIMENSIONS];
    nodes.push({
      id,
      type,
      position: { x: 0, y: 0 },
      data: { ...data, resourceType: type },
      width: dims.width,
      height: dims.height,
    });
  }

  function addEdge(source: string, target: string, type: keyof typeof INITX_EDGE_STYLES) {
    const edgeId = `${source}->${target}`;
    if (seenEdges.has(edgeId)) return;
    seenEdges.add(edgeId);
    edges.push(makeEdge(source, target, type));
  }

  function renderPkgxChildren(pc: PkgxConfig, pcId: string, parentPattern?: string) {
    // A child stays visible when its parent config or rule matched, since it
    // is part of the context of that match.
    const parentHit = hit(pc) || (parentPattern !== undefined && hit(parentPattern));

    if (pc.use) {
      for (const inc of pc.use) {
        if (!visibleTypes.initxInclude) continue;
        if (!parentHit && !hit(inc)) continue;
        const incId = `inc-${inc.name}`;
        addNode(incId, 'initxInclude', { ...inc });
        addEdge(pcId, incId, 'pkgx-inc');
      }
    }

    if (pc.mods) {
      for (const mod of pc.mods) {
        if (!visibleTypes.initxMod) continue;
        if (!parentHit && !hit(mod)) continue;
        const modId = `mod-${mod.name}`;
        addNode(modId, 'initxMod', { ...mod });
        addEdge(pcId, modId, 'pkgx-mod');
      }
    }
  }

  // --- Initx rules ---
  for (let i = 0; i < topology.initx_rules.length; i++) {
    const rule = topology.initx_rules[i];
    if (!visibleTypes.initxRule) continue;

    // Deep match: the rule surfaces if anything inside it matches, including
    // its supervisors, its pkgx config and that config's includes and mods.
    if (!hit(rule)) continue;
    const patternHit = hit(rule.pattern);

    const hrId = `ir-${i}`;
    addNode(hrId, 'initxRule', { ...rule });

    if (rule.supervisor) {
      for (const sv of rule.supervisor) {
        if (!visibleTypes.initxSupervisor) continue;
        if (!patternHit && !hit(sv)) continue;
        const svId = `sv-${rule.pattern}-${sv.name}`;
        addNode(svId, 'initxSupervisor', { ...sv, hostPattern: rule.pattern });
        addEdge(hrId, svId, 'ir-sv');
      }
    }

    if (rule.pkgx_config && visibleTypes.pkgxConfig) {
      const pc = rule.pkgx_config;
      if (patternHit || hit(pc)) {
        const pcId = `pkgx-${pc.name}`;
        addNode(pcId, 'pkgxConfig', { ...pc });
        addEdge(hrId, pcId, 'ir-pkgx');
        renderPkgxChildren(pc, pcId, rule.pattern);
      }
    }
  }

  // --- Standalone pkgx configs (not linked via initx rules) ---
  if (visibleTypes.pkgxConfig && topology.pkgx_configs) {
    for (const pc of topology.pkgx_configs) {
      if (!hit(pc)) continue;

      const pcId = `pkgx-${pc.name}`;
      addNode(pcId, 'pkgxConfig', { ...pc });
      renderPkgxChildren(pc, pcId);
    }
  }

  // Run dagre layout
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'TB', nodesep: 50, ranksep: 110 });

  for (const node of nodes) {
    const dims = INITX_NODE_DIMENSIONS[node.type as keyof typeof INITX_NODE_DIMENSIONS];
    g.setNode(node.id, { width: dims.width, height: dims.height });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  for (const node of nodes) {
    const pos = g.node(node.id);
    const dims = INITX_NODE_DIMENSIONS[node.type as keyof typeof INITX_NODE_DIMENSIONS];
    node.position = {
      x: pos.x - dims.width / 2,
      y: pos.y - dims.height / 2,
    };
  }

  return { nodes, edges };
}