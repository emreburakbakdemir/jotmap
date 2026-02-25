import { useState } from 'react';
import { useTopology } from './hooks/useTopology';
import { useFilters } from './hooks/useFilters';
import { Sidebar } from './components/Sidebar';
import { ResourceBrowser } from './components/ResourceBrowser';
import { GraphView } from './components/GraphView';
import { ViewTabBar, type ViewMode } from './components/ViewTabBar';
import { DetailPanel, type SelectedResource } from './components/DetailPanel';
import { LoadingSpinner, ErrorCard, EmptyState } from './components/StatusScreens';

export default function App() {
  const [selectedProject, setSelectedProject] = useState('jotform-rds');
  const [selected, setSelected] = useState<SelectedResource | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const { topology, loading, error } = useTopology(selectedProject);
  const filters = useFilters();

  function handleProjectChange(project: string) {
    setSelectedProject(project);
    setSelected(null);
    filters.resetFilters();
  }

  if (loading) return <LoadingSpinner />;
  if (error)   return <ErrorCard message={error} onRetry={() => setSelectedProject(selectedProject)} />;
  if (!topology?.load_balancers.length) return <EmptyState />;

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
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <ViewTabBar activeTab={viewMode} onTabChange={setViewMode} />
        <div style={{ flex: 1, overflow: 'hidden' }}>
          {viewMode === 'list' ? (
            <ResourceBrowser
              topology={topology}
              search={filters.search}
              visibleTypes={filters.visibleTypes}
              visibleStatuses={filters.visibleStatuses}
              selected={selected}
              onSelect={setSelected}
            />
          ) : (
            <GraphView
              topology={topology}
              search={filters.search}
              visibleTypes={filters.visibleTypes}
              visibleStatuses={filters.visibleStatuses}
              selected={selected}
              onSelect={setSelected}
            />
          )}
        </div>
      </div>
      {selected && (
        <DetailPanel
          selected={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
