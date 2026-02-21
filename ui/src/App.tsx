import { useState, useMemo } from 'react';
import type { Node } from 'reactflow';
import { useTopology } from './hooks/useTopology';
import { useFilters, useFilteredGraph } from './hooks/useFilters';
import { buildLayout } from './utils/layoutEngine';
import { TopologyCanvas } from './components/TopologyCanvas';
import { DetailPanel } from './components/DetailPanel';
import { Sidebar } from './components/Sidebar';

export default function App() {
  const [selectedProject, setSelectedProject] = useState('jotform-rds');
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);

  const { topology, loading, error } = useTopology(selectedProject);
  const filters = useFilters();

  const layout = useMemo(() => {
    return topology ? buildLayout(topology) : { nodes: [], edges: [] };
  }, [topology]);

  const { nodes, edges } = useFilteredGraph(
    layout.nodes,
    layout.edges,
    filters.visibleTypes,
    filters.visibleStatuses,
    filters.search,
    selectedNode?.id ?? null,
  );

  function handleProjectChange(project: string) {
    setSelectedProject(project);
    setSelectedNode(null);
    filters.resetFilters();
  }

  if (loading) return <div>Loading...</div>;
  if (error)   return <div>Error: {error}</div>;
  if (!topology) return null;

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh' }}>
      <Sidebar
        topology={topology}
        selectedProject={selectedProject}
        onProjectChange={handleProjectChange}
        search={filters.search}
        onSearchChange={filters.setSearch}
        visibleTypes={filters.visibleTypes}
        onVisibleTypesChange={filters.setVisibleTypes}
        visibleStatuses={filters.visibleStatuses}
        onVisibleStatusesChange={filters.setVisibleStatuses}
      />
      <div style={{ flex: 1, height: '100%' }}>
        <TopologyCanvas
          nodes={nodes}
          edges={edges}
          onNodeClick={setSelectedNode}
        />
      </div>
      {selectedNode && (
        <DetailPanel
          node={selectedNode}
          onClose={() => setSelectedNode(null)}
        />
      )}
    </div>
  );
}
