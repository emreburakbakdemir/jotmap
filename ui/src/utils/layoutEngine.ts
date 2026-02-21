import dagre from '@dagrejs/dagre';
import type { Node, Edge } from 'reactflow';
import type { Topology } from '../types/topology';
import { NODE_DIMENSIONS, DAGRE_CONFIG, EDGE_STYLES, EDGE_LABELS, EDGE_LABEL_STYLE, EDGE_LABEL_BG_STYLE } from './constants';

type EdgeType = keyof typeof EDGE_STYLES;

function makeEdge(id: string, source: string, target: string, type: EdgeType): Edge {
    return {
        id,
        source,
        target,
        label: EDGE_LABELS[type],
        style: EDGE_STYLES[type],
        labelStyle: EDGE_LABEL_STYLE,
        labelBgStyle: EDGE_LABEL_BG_STYLE,
    };
}

export function buildLayout(topology: Topology): { nodes: Node[]; edges: Edge[] } {
    const nodes: Node[] = [];
    const edges: Edge[] = [];

    // Walk the hierarchy
    topology.load_balancers.forEach(lb => {
        const lbId = `lb-${lb.name}`;

        nodes.push({
            id: lbId, type: 'lb', position: { x: 0, y: 0 },
            data: { ...lb, label: lb.name },
        });

        lb.backend_services.forEach(bs => {
            const bsId = `bs-${lb.name}-${bs.name}`;

            nodes.push({
                id: bsId, type: 'backendService', position: { x: 0, y: 0 },
                data: { ...bs, label: bs.name },
            });
            edges.push(makeEdge(`e-${lbId}-${bsId}`, lbId, bsId, 'lb-bs'));

            bs.backends.forEach(backend => {
                const ig = backend.group;
                const igId = `ig-${lb.name}-${bs.name}-${ig.name}`;

                nodes.push({
                    id: igId, type: 'instanceGroup', position: { x: 0, y: 0 },
                    data: { ...ig, label: ig.name },
                });
                edges.push(makeEdge(`e-${bsId}-${igId}`, bsId, igId, 'bs-ig'));

                ig.instances.forEach(vm => {
                    const vmId = `vm-${lb.name}-${bs.name}-${ig.name}-${vm.name}`;

                    nodes.push({
                        id: vmId, type: 'instance', position: { x: 0, y: 0 },
                        data: { ...vm, label: vm.name },
                    });
                    edges.push(makeEdge(`e-${igId}-${vmId}`, igId, vmId, 'ig-vm'));
                });
            });
        });

        lb.health_checks.forEach(hc => {
            const hcId = `hc-${lb.name}-${hc.name}`;

            nodes.push({
                id: hcId, type: 'healthCheck', position: { x: 0, y: 0 },
                data: { ...hc, label: hc.name },
            });
            edges.push(makeEdge(`e-${lbId}-${hcId}`, lbId, hcId, 'lb-hc'));
        });
    });

    // Deduplicate nodes (same hc shared across LBs)
    const seen = new Set<string>();
    const uniqueNodes = nodes.filter(n => {
        if (seen.has(n.id)) return false;
        seen.add(n.id);
        return true;
    });

    // Run dagre layout
    const g = new dagre.graphlib.Graph();
    g.setGraph(DAGRE_CONFIG);
    g.setDefaultEdgeLabel(() => ({}));

    uniqueNodes.forEach(n => {
        const dims = NODE_DIMENSIONS[n.type as keyof typeof NODE_DIMENSIONS];
        g.setNode(n.id, { width: dims.width, height: dims.height });
    });

    edges.forEach(e => g.setEdge(e.source, e.target));

    dagre.layout(g);

    // Copy positions back
    uniqueNodes.forEach(n => {
        const pos = g.node(n.id);
        const dims = NODE_DIMENSIONS[n.type as keyof typeof NODE_DIMENSIONS];
        n.position = {
            x: pos.x - dims.width / 2,
            y: pos.y - dims.height / 2,
        };
    });

    return { nodes: uniqueNodes, edges };
}