import type { Node, Edge } from 'reactflow';

export function applyDimming(nodes: Node[], 
                            edges: Edge[], 
                            selectedNodeId: string | null): Node[] {

    if (!selectedNodeId) return nodes;

    const highlighted = new Set<string>([selectedNodeId]);

    for (const edge of edges) {
        if (edge.source === selectedNodeId) highlighted.add(edge.target);
        if (edge.target === selectedNodeId) highlighted.add(edge.source);
    }

    return nodes.map(n => ({
        ...n,
        data: { ...n.data, dimmed: !highlighted.has(n.id) },
    }));
}