import type { Node, Edge } from '@xyflow/react';

// Walk upward collecting all ancestors. Returns the set of ancestor IDs.
function collectAncestors(startId: string, edges: Edge[]): Set<string> {
  const ancestors = new Set<string>();
  const queue = [startId];
  const visited = new Set<string>([startId]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of edges) {
      if (edge.target === current && !visited.has(edge.source)) {
        visited.add(edge.source);
        ancestors.add(edge.source);
        queue.push(edge.source);
      }
    }
  }
  return ancestors;
}

// Walk downward collecting all descendants of a given node.
function collectDescendants(startId: string, edges: Edge[]): Set<string> {
  const descendants = new Set<string>();
  const queue = [startId];
  const visited = new Set<string>([startId]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of edges) {
      if (edge.source === current && !visited.has(edge.target)) {
        visited.add(edge.target);
        descendants.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  return descendants;
}

function getConnected(startId: string, edges: Edge[]): Set<string> {
  const visible = new Set<string>([startId]);

  // All ancestors (e.g. bs, lb when selecting ig)
  const ancestors = collectAncestors(startId, edges);
  for (const id of ancestors) visible.add(id);

  // All descendants of the selected node (e.g. vm when selecting ig)
  const descendants = collectDescendants(startId, edges);
  for (const id of descendants) visible.add(id);

  // Direct children of each ancestor that are NOT sibling subtrees.
  // This makes health checks visible when selecting ig, because hc is a
  // direct child of bs (the ancestor) — but we only add the immediate
  // children, not their subtrees, to avoid pulling in unrelated branches.
  for (const ancestorId of ancestors) {
    for (const edge of edges) {
      if (edge.source === ancestorId) {
        // Only add if it's not already a sibling ig/vm (i.e. not a node
        // whose subtree leads to a different branch than the selected node).
        // We include it only if it's already visible OR it has no descendants
        // that conflict (i.e. its own descendants don't include other instance groups).
        const childId = edge.target;
        if (!visible.has(childId)) {
          // Include this child only if it is a leaf or its descendants
          // are all already in visible (meaning it's on our branch).
          const childDescendants = collectDescendants(childId, edges);
          const isOnOurBranch =
            childDescendants.size === 0 ||
            [...childDescendants].every(d => visible.has(d));
          if (isOnOurBranch) {
            visible.add(childId);
            for (const d of childDescendants) visible.add(d);
          }
        }
      }
    }
  }

  return visible;
}

export function applyDimming(
  nodes: Node[],
  edges: Edge[],
  selectedNodeId: string | null,
): { nodes: Node[]; edges: Edge[] } {
  if (!selectedNodeId) return { nodes, edges };

  const connected = getConnected(selectedNodeId, edges);

  const dimmedNodes = nodes.map(n => ({
    ...n,
    data: { ...n.data, dimmed: !connected.has(n.id) },
  }));

  const dimmedEdges = edges.map(e => ({
    ...e,
    style: {
      ...e.style,
      opacity: connected.has(e.source) && connected.has(e.target) ? 1 : 0.08,
    },
  }));

  return { nodes: dimmedNodes, edges: dimmedEdges };
}
