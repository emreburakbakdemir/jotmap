import { useState } from 'react';
import { useTopology } from './hooks/useTopology';
import { useInitxTopology } from './hooks/useInitxTopology';
import { useFilters } from './hooks/useFilters';
import { useInitxFilters } from './hooks/useInitxFilters';
import { Sidebar } from './components/Sidebar';
import { ResourceBrowser } from './components/ResourceBrowser';
import { GraphView } from './components/GraphView';
import { InitxView } from './components/InitxView';
import { InitxResourceBrowser } from './components/InitxResourceBrowser';
import { ViewTabBar, type ViewMode } from './components/ViewTabBar';
import { DetailPanel, type SelectedResource } from './components/DetailPanel';
import { LoadingSpinner, ErrorCard, EmptyState } from './components/StatusScreens';

export type DataSource = 'gcp' | 'initx';

export default function App() {
  const [dataSource, setDataSource] = useState<DataSource>('gcp');
  const [selectedProject, setSelectedProject] = useState('jotform-rds');
  const [selected, setSelected] = useState<SelectedResource | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const { topology: gcpTopology, loading: gcpLoading, error: gcpError } = useTopology(selectedProject);
  const { topology: initxTopology, loading: initxLoading, error: initxError } = useInitxTopology();
  const gcpFilters = useFilters();
  const initxFilters = useInitxFilters();

  function handleProjectChange(project: string) {
    setSelectedProject(project);
    setSelected(null);
    gcpFilters.resetFilters();
  }

  function handleDataSourceChange(source: DataSource) {
    setDataSource(source);
    setSelected(null);
    gcpFilters.resetFilters();
    initxFilters.resetFilters();
  }

  // Loading / error states based on active data source
  const loading = dataSource === 'gcp' ? gcpLoading : initxLoading;
  const error = dataSource === 'gcp' ? gcpError : initxError;

  if (loading) return <LoadingSpinner />;
  if (error)   return <ErrorCard message={error} onRetry={() => dataSource === 'gcp' ? setSelectedProject(selectedProject) : setDataSource('initx')} />;

  if (dataSource === 'gcp' && !gcpTopology?.load_balancers.length) return <EmptyState />;
  if (dataSource === 'initx' && !initxTopology?.initx_rules.length) return <EmptyState />;

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh' }}>
      <Sidebar
        dataSource={dataSource}
        onDataSourceChange={handleDataSourceChange}
        topology={gcpTopology}
        initxTopology={initxTopology}
        selectedProject={selectedProject}
        onProjectChange={handleProjectChange}
        search={dataSource === 'gcp' ? gcpFilters.search : initxFilters.search}
        onSearchChange={dataSource === 'gcp' ? gcpFilters.setSearch : initxFilters.setSearch}
        visibleTypes={gcpFilters.visibleTypes}
        onVisibleTypesChange={gcpFilters.setVisibleTypes}
        visibleStatuses={gcpFilters.visibleStatuses}
        onVisibleStatusesChange={gcpFilters.setVisibleStatuses}
        initxVisibleTypes={initxFilters.visibleTypes}
        onInitxVisibleTypesChange={initxFilters.setVisibleTypes}
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <ViewTabBar activeTab={viewMode} onTabChange={setViewMode} />
        <div style={{ flex: 1, overflow: 'hidden' }}>
          {dataSource === 'gcp' ? (
            viewMode === 'list' ? (
              <ResourceBrowser
                topology={gcpTopology!}
                search={gcpFilters.search}
                visibleTypes={gcpFilters.visibleTypes}
                visibleStatuses={gcpFilters.visibleStatuses}
                selected={selected}
                onSelect={setSelected}
              />
            ) : (
              <GraphView
                topology={gcpTopology!}
                search={gcpFilters.search}
                visibleTypes={gcpFilters.visibleTypes}
                visibleStatuses={gcpFilters.visibleStatuses}
                selected={selected}
                onSelect={setSelected}
              />
            )
          ) : (
            viewMode === 'list' ? (
              <InitxResourceBrowser
                topology={initxTopology!}
                search={initxFilters.search}
                visibleTypes={initxFilters.visibleTypes}
                selected={selected}
                onSelect={setSelected}
              />
            ) : (
              <InitxView
                topology={initxTopology!}
                search={initxFilters.search}
                visibleTypes={initxFilters.visibleTypes}
                selected={selected}
                onSelect={setSelected}
              />
            )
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
