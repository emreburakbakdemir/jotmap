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
import { DiscoverPanel } from './components/DiscoverPanel';
import { LoadingSpinner, ErrorCard } from './components/StatusScreens';
import { THEME } from './utils/constants';
import { useTheme } from './utils/theme';
import { useWatch } from './hooks/useWatch';
import { useTopologyHistory } from './hooks/useTopologyHistory';
import { useDiscoverLog } from './hooks/useDiscoverLog';

export type DataSource = 'gcp' | 'initx';

export default function App() {
  const { isDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  const [dataSource, setDataSource] = useState<DataSource>('gcp');
  const [selectedProject, setSelectedProject] = useState('jotform-rds');
  const [selected, setSelected] = useState<SelectedResource | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [showDiscoverPanel, setShowDiscoverPanel] = useState(false);
  const [discoverProjectId, setDiscoverProjectId] = useState('');

  const { topology: gcpTopology, loading: gcpLoading, error: gcpError, refresh: refreshTopology } = useTopology(selectedProject);
  const { topology: initxTopology, loading: initxLoading, error: initxError } = useInitxTopology();
  const gcpFilters = useFilters();
  const initxFilters = useInitxFilters();
  const watch = useWatch(refreshTopology);
  const history = useTopologyHistory(selectedProject, gcpTopology);

  // Tailed at the App level (not inside DiscoverPanel) so console output
  // survives the panel being closed and reopened.
  const consoleProjectId = watch.status?.watching ? (watch.status.project_id ?? null) : (discoverProjectId || null);
  const consoleLines = useDiscoverLog(consoleProjectId);

  // Keep showing whatever was already loaded until the newly selected
  // history entry actually finishes loading — history.pinnedTopology only
  // updates once its fetch resolves (see useTopologyHistory), so falling
  // back to gcpTopology here just covers the brief window before the very
  // first history selection has ever resolved.
  const displayedGcpTopology = history.pinnedTopology ?? gcpTopology;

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

  function handleDiscovered() {
    refreshTopology();
    history.selectEntry(null);
  }

  const loading = dataSource === 'gcp' ? gcpLoading : initxLoading;
  const error = dataSource === 'gcp' ? gcpError : initxError;

  if (loading) return <LoadingSpinner />;
  if (error)   return <ErrorCard message={error} onRetry={refreshTopology} />;

  const noGcpData = dataSource === 'gcp' && !displayedGcpTopology?.load_balancers.length;
  const noInitxData = dataSource === 'initx' && !initxTopology?.initx_rules.length;

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh' }}>
      <Sidebar
        dataSource={dataSource}
        onDataSourceChange={handleDataSourceChange}
        topology={displayedGcpTopology}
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
        history={history}
      />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <ViewTabBar
          activeTab={viewMode}
          onTabChange={setViewMode}
          onDiscover={() => setShowDiscoverPanel(true)}
          watching={watch.status?.watching ?? false}
          justDiscovered={watch.justDiscovered}
        />

        <div style={{ flex: 1, overflow: 'hidden' }}>
          {(noGcpData || noInitxData) ? (
            <div style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
              fontFamily: 'monospace',
              color: t.textMuted,
            }}>
              <div style={{ fontSize: 32, opacity: 0.3 }}>⬡</div>
              <div style={{ fontSize: 13, color: t.textSecond }}>No topology data available</div>
              <div style={{ fontSize: 11 }}>
                {dataSource === 'gcp'
                  ? 'Run discovery to fetch your GCP infrastructure'
                  : 'No initx topology found'}
              </div>
              {dataSource === 'gcp' && (
                <button
                  onClick={() => setShowDiscoverPanel(true)}
                  style={{
                    marginTop: 8,
                    padding: '8px 20px',
                    background: '#3b82f6',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontFamily: 'monospace',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  ⬡ Run Discovery
                </button>
              )}
            </div>
          ) : dataSource === 'gcp' ? (
            viewMode === 'list' ? (
              <ResourceBrowser
                topology={displayedGcpTopology!}
                search={gcpFilters.search}
                visibleTypes={gcpFilters.visibleTypes}
                visibleStatuses={gcpFilters.visibleStatuses}
                selected={selected}
                onSelect={setSelected}
              />
            ) : (
              <GraphView
                topology={displayedGcpTopology!}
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

      {showDiscoverPanel && (
        <DiscoverPanel
          onDiscovered={handleDiscovered}
          onClose={() => setShowDiscoverPanel(false)}
          watch={watch}
          projectId={discoverProjectId}
          onProjectIdChange={setDiscoverProjectId}
          consoleLines={consoleLines}
          consoleProjectId={consoleProjectId}
        />
      )}
    </div>
  );
}
