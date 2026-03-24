import type { Node, Edge } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import type { InitxTopology } from '../types/initx';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';
import type { ResourceType } from '../components/DetailPanel';
import { INITX_NODE_DIMENSIONS, INITX_EDGE_STYLES } from './constants';

export interface BuildInitxGraphOptions {
  topology: InitxTopology;
  search: string;
  visibleTypes: InitxVisibleTypes;
}

function matches(name: string, search: string): boolean {
  if (!search) return true;
  return name.toLowerCase().includes(search.toLowerCase());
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
  const { topology, search, visibleTypes } = opts;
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

  for (let i = 0; i < topology.host_rules.length; i++) {
    const rule = topology.host_rules[i];
    if (!visibleTypes.initxHostRule) continue;

    // Check if this rule or any descendant matches search
    if (search && !matches(rule.pattern, search)) {
      const hasSvMatch = rule.supervisor?.some(sv => matches(sv.name, search)) ?? false;
      const hasAcMatch = rule.app_config ? matches(rule.app_config.name, search) : false;
      const hasIncMatch = rule.app_config?.use?.some(inc => matches(inc.name, search)) ?? false;
      const hasModMatch = rule.app_config?.mods?.some(mod => matches(mod.name, search)) ?? false;
      if (!hasSvMatch && !hasAcMatch && !hasIncMatch && !hasModMatch) continue;
    }

    const hrId = `hr-${i}`;
    addNode(hrId, 'initxHostRule', { ...rule });

    // Supervisors
    if (rule.supervisor) {
      for (const sv of rule.supervisor) {
        if (!visibleTypes.initxSupervisor) continue;
        if (search && !matches(sv.name, search) && !matches(rule.pattern, search)) continue;

        const svId = `sv-${rule.pattern}-${sv.name}`;
        addNode(svId, 'initxSupervisor', { ...sv, hostPattern: rule.pattern });
        addEdge(hrId, svId, 'hr-sv');
      }
    }

    // AppConfig
    if (rule.app_config && visibleTypes.initxAppConfig) {
      const ac = rule.app_config;
      if (!search || matches(ac.name, search) || matches(rule.pattern, search) ||
          ac.use?.some(inc => matches(inc.name, search)) ||
          ac.mods?.some(mod => matches(mod.name, search))) {

        const acId = `ac-${ac.name}`;
        addNode(acId, 'initxAppConfig', { ...ac });
        addEdge(hrId, acId, 'hr-ac');

        // Includes
        if (ac.use) {
          for (const inc of ac.use) {
            if (!visibleTypes.initxInclude) continue;
            if (search && !matches(inc.name, search) && !matches(ac.name, search) && !matches(rule.pattern, search)) continue;

            const incId = `inc-${inc.name}`;
            addNode(incId, 'initxInclude', { ...inc });
            addEdge(acId, incId, 'ac-inc');
          }
        }

        // Mods
        if (ac.mods) {
          for (const mod of ac.mods) {
            if (!visibleTypes.initxMod) continue;
            if (search && !matches(mod.name, search) && !matches(ac.name, search) && !matches(rule.pattern, search)) continue;

            const modId = `mod-${mod.name}`;
            addNode(modId, 'initxMod', { ...mod });
            addEdge(acId, modId, 'ac-mod');
          }
        }
      }
    }
  }

  // Run dagre layout
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    nodesep: 50,
    ranksep: 180,
  });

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
