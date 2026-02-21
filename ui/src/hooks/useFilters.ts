import { useState, useMemo } from 'react';
import type { Node, Edge } from 'reactflow';
import type { VisibleTypes, VisibleStatuses } from '../components/Sidebar';
import { applyDimming } from '../utils/dimNodes';

export function useFilters() {
  const [search, setSearch] = useState('');
  const [visibleTypes, setVisibleTypes] = useState<VisibleTypes>({
    lb: true,
    backendService: true,
    instanceGroup: true,
    instance: true,
    healthCheck: true,
  });
  const [visibleStatuses, setVisibleStatuses] = useState<VisibleStatuses>({
    RUNNING: true,
    STOPPED: true,
    TERMINATED: true,
  });

  function resetFilters() {
    setSearch('');
    setVisibleTypes({
      lb: true, backendService: true, instanceGroup: true,
      instance: true, healthCheck: true,
    });
    setVisibleStatuses({ RUNNING: true, STOPPED: true, TERMINATED: true });
  }

  return {
    search, setSearch,
    visibleTypes, setVisibleTypes,
    visibleStatuses, setVisibleStatuses,
    resetFilters,
  };
}

function filterByType(nodes: Node[], visibleTypes: VisibleTypes): Node[] {
  return nodes.filter(n => {
    const type = n.type as keyof VisibleTypes;
    return !(type in visibleTypes) || visibleTypes[type];
  });
}

function filterByStatus(nodes: Node[], visibleStatuses: VisibleStatuses): Node[] {
  return nodes.filter(n => {
    if (n.type !== 'instance') return true;
    const status = n.data.status as keyof VisibleStatuses;
    return visibleStatuses[status] ?? true;
  });
}

function applySearch(nodes: Node[], search: string): Node[] {
  if (search.length <= 1) return nodes;
  const q = search.toLowerCase();
  return nodes.map(n => ({
    ...n,
    data: { ...n.data, dimmed: !n.data.name?.toLowerCase().includes(q) },
  }));
}

function cleanEdges(edges: Edge[], activeNodeIds: Set<string>, dimmedNodeIds: Set<string>): Edge[] {
  return edges
    .filter(e => activeNodeIds.has(e.source) && activeNodeIds.has(e.target))
    .map(e => {
      const dimmed = dimmedNodeIds.has(e.source) || dimmedNodeIds.has(e.target);
      return dimmed
        ? { ...e, style: { ...e.style, opacity: 0.1 } }
        : e;
    });
}

export function useFilteredGraph(
  nodes: Node[],
  edges: Edge[],
  visibleTypes: VisibleTypes,
  visibleStatuses: VisibleStatuses,
  search: string,
  selectedNodeId: string | null,
) {
  return useMemo(() => {
    let filtered = filterByType(nodes, visibleTypes);
    filtered = filterByStatus(filtered, visibleStatuses);
    filtered = applySearch(filtered, search);

    if (search.length <= 1) {
      filtered = applyDimming(filtered, edges, selectedNodeId);
    }

    const activeNodeIds = new Set(filtered.map(n => n.id));
    const dimmedNodeIds = new Set(filtered.filter(n => n.data.dimmed).map(n => n.id));
    const visibleEdges = cleanEdges(edges, activeNodeIds, dimmedNodeIds);

    return { nodes: filtered, edges: visibleEdges };
  }, [nodes, edges, visibleTypes, visibleStatuses, search, selectedNodeId]);
}