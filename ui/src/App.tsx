import { useState, useEffect } from 'react';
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
  const [selected, setSelected] = useState<SelectedResource | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [showDiscoverPanel, setShowDiscoverPanel] = useState(false);
  const [discoverProjectId, setDiscoverProjectId] = useState('');

  // Which saved initx config the GCP topology is correlated against, or null
  // for the pristine view. Correlation happens server-side per request, so
  // changing this never mutates what is stored.
  const [correlateWith, setCorrelateWith] = useState<string | null>(null);

  const { topology: gcpTopology, loading: gcpLoading, error: gcpError, refresh: refreshTopology } = useTopology(correlateWith);
  const initx = useInitxTopology();
  const {
    topology: initxTopology,
    loading: initxLoading,
    configured: initxConfigured,
    configuring: initxConfiguring,
    configureError: initxConfigureError,
    configure: configureInitx,
  } = initx;
  const [initxPathInput, setInitxPathInput] = useState('');
  const gcpFilters = useFilters();
  const initxFilters = useInitxFilters();
  const watch = useWatch(refreshTopology);
  const history = useTopologyHistory(gcpTopology, correlateWith);

  // With auto-correlate on, loading an initx config also points the GCP view
  // at it. Keyed on the resolved name rather than the hook's object, which is
  // replaced on every poll — re-running on each tick would fight a manual
  // selection made from the sidebar.
  const autoTarget = initx.autoCorrelate ? initx.activeSaved : null;
  useEffect(() => {
    if (autoTarget) setCorrelateWith(autoTarget);
  }, [autoTarget]);

  // A correlation target that has since been deleted would 400 every request.
  useEffect(() => {
    if (correlateWith && !initx.saved.some(e => e.name === correlateWith)) {
      setCorrelateWith(null);
    }
  }, [correlateWith, initx.saved]);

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

  // Follows whatever is on screen, so pinning another project's snapshot
  // relabels the sidebar to that project rather than the last-discovered one.
  const activeProject = displayedGcpTopology?.project_id ?? '';

  // A newly loaded topology starts with everything selected, so its resources
  // are all visible rather than inheriting filters aimed at the previous one —
  // whose types it may not even have. Keyed on the snapshot's own identity
  // rather than the object, since useTopology refetches on a timer and hands
  // back a fresh object each poll; resetting on that would fight the user's
  // clicks. Covers both paths, as a discovery and a history selection each
  // land here as a different project_id/discovered_at pair.
  const displayedGcpId = displayedGcpTopology
    ? `${displayedGcpTopology.project_id}@${displayedGcpTopology.discovered_at}`
    : null;
  useEffect(() => {
    if (displayedGcpId) gcpFilters.resetTypeFilters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayedGcpId]);

  // initx has no discovery timestamp; its source path is what changes when a
  // different config is loaded.
  const initxId = initxTopology?.source ?? null;
  useEffect(() => {
    if (initxId) initxFilters.resetTypeFilters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initxId]);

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

  if (loading) return <LoadingSpinner />;
  if (dataSource === 'gcp' && gcpError) return <ErrorCard message={gcpError} onRetry={refreshTopology} />;

  // A project is only empty when it turned up nothing at all. Keying this on
  // load_balancers alone hid projects that have instances or firewalls but no
  // LB in front of them. Every list is optional — the API omits empty ones.
  const gcpResourceCount = displayedGcpTopology
    ? (displayedGcpTopology.load_balancers?.length ?? 0)
      + (displayedGcpTopology.backend_services?.length ?? 0)
      + (displayedGcpTopology.instance_groups?.length ?? 0)
      + (displayedGcpTopology.instances?.length ?? 0)
      + (displayedGcpTopology.health_checks?.length ?? 0)
      + (displayedGcpTopology.firewalls?.length ?? 0)
    : 0;
  const noGcpData = dataSource === 'gcp' && gcpResourceCount === 0;

  // A discovery that ran and came back with nothing, as opposed to no
  // discovery having happened yet — most often a mistyped project ID. The two
  // want different advice, so the empty state distinguishes them.
  const emptyDiscovery = noGcpData && !!displayedGcpTopology?.project_id;
  const noInitxData = dataSource === 'initx' && !initxTopology?.initx_rules.length;

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh' }}>
      <Sidebar
        dataSource={dataSource}
        onDataSourceChange={handleDataSourceChange}
        topology={displayedGcpTopology}
        initxTopology={initxTopology}
        activeProject={activeProject}
        search={dataSource === 'gcp' ? gcpFilters.search : initxFilters.search}
        onSearchChange={dataSource === 'gcp' ? gcpFilters.setSearch : initxFilters.setSearch}
        visibleTypes={gcpFilters.visibleTypes}
        onVisibleTypesChange={gcpFilters.setVisibleTypes}
        visibleStatuses={gcpFilters.visibleStatuses}
        onVisibleStatusesChange={gcpFilters.setVisibleStatuses}
        initxVisibleTypes={initxFilters.visibleTypes}
        onInitxVisibleTypesChange={initxFilters.setVisibleTypes}
        history={history}
        initx={initx}
        correlateWith={correlateWith}
        onCorrelateWithChange={setCorrelateWith}
        hasDiscovery={!!gcpTopology}
        onGoToInitx={() => handleDataSourceChange('initx')}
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
              background: t.bg,
            }}>
              <div style={{ fontSize: 32, opacity: 0.3 }}>⬡</div>
              <div style={{ fontSize: 13, color: t.textSecond }}>
                {dataSource === 'gcp' && emptyDiscovery
                  ? `No resources found in "${displayedGcpTopology!.project_id}"`
                  : 'No topology data available'}
              </div>
              <div style={{ fontSize: 11, textAlign: 'center', lineHeight: 1.6 }}>
                {dataSource === 'gcp'
                  ? emptyDiscovery
                    ? <>Discovery completed but returned nothing.<br />Check the project ID is spelled correctly and that you have access to it.</>
                    : 'Run discovery to fetch your GCP infrastructure'
                  : initxConfigured
                    ? 'No initx rules found'
                    : 'No initx config path set yet'}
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
                  {emptyDiscovery ? '⬡ Try Another Project' : '⬡ Run Discovery'}
                </button>
              )}
              {dataSource === 'initx' && !initxConfigured && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, marginTop: 8, width: 340 }}>
                  {/* Saved configs first — the common case once anything has
                      been saved, and the only route that carries per-config
                      resolver directories. */}
                  {initx.saved.length > 0 && (
                    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 10, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Saved configs
                      </div>
                      <select
                        value=""
                        disabled={initxConfiguring}
                        onChange={e => { if (e.target.value) initx.selectSaved(e.target.value); }}
                        style={{
                          width: '100%', padding: '8px 10px', fontSize: 12, fontFamily: 'monospace',
                          border: `1px solid ${t.border}`, borderRadius: 4,
                          background: t.inputBg, color: t.inputText, cursor: 'pointer',
                        }}
                      >
                        <option value="">Select a saved config…</option>
                        {initx.saved.map(e => (
                          <option key={e.name} value={e.name}>{e.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <label style={{
                    width: '100%', padding: '8px 20px', background: '#3b82f6', color: '#fff',
                    border: 'none', borderRadius: 4, cursor: initxConfiguring ? 'default' : 'pointer',
                    opacity: initxConfiguring ? 0.6 : 1, fontFamily: 'monospace', fontSize: 12,
                    fontWeight: 700, textAlign: 'center',
                  }}>
                    ⬆ Upload initx.yml
                    <input
                      type="file"
                      accept=".yml,.yaml"
                      disabled={initxConfiguring}
                      style={{ display: 'none' }}
                      onChange={e => {
                        const file = e.target.files?.[0];
                        // Clear the input so re-picking the same file still fires.
                        e.target.value = '';
                        if (file) initx.uploadConfig(file);
                      }}
                    />
                  </label>

                  {/* The escape hatch: only works when the file already sits on
                      the server's own filesystem. */}
                  <details style={{ width: '100%', fontSize: 11 }}>
                    <summary style={{ cursor: 'pointer', color: t.textMuted }}>
                      Or load from a server path
                    </summary>
                    <form
                      onSubmit={e => {
                        e.preventDefault();
                        if (initxPathInput.trim()) configureInitx(initxPathInput.trim());
                      }}
                      style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}
                    >
                      <div style={{ color: t.textMuted, fontSize: 10, lineHeight: 1.5, textAlign: 'left' }}>
                        Read by the machine running jotmap, not this browser. Absolute,
                        or relative to the directory the server was started from.
                      </div>
                      <input
                        type="text"
                        value={initxPathInput}
                        onChange={e => setInitxPathInput(e.target.value)}
                        placeholder="/path/to/initx.yml"
                        style={{
                          width: '100%', padding: '8px 10px', background: t.inputBg, color: t.inputText,
                          border: `1px solid ${t.border}`, borderRadius: 4,
                          fontFamily: 'monospace', fontSize: 12, boxSizing: 'border-box',
                        }}
                      />
                      <button
                        type="submit"
                        disabled={initxConfiguring || !initxPathInput.trim()}
                        style={{
                          padding: '8px 20px', background: 'transparent', color: t.textSecond,
                          border: `1px solid ${t.border}`, borderRadius: 4,
                          cursor: initxConfiguring ? 'default' : 'pointer',
                          opacity: initxConfiguring ? 0.6 : 1,
                          fontFamily: 'monospace', fontSize: 12, fontWeight: 700,
                        }}
                      >
                        {initxConfiguring ? 'Loading...' : 'Load Config'}
                      </button>
                    </form>
                  </details>

                  {initxConfigureError && (
                    <div style={{ fontSize: 11, color: '#ef4444', textAlign: 'center' }}>{initxConfigureError}</div>
                  )}
                </div>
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
                unconnectedGridColumns={gcpFilters.unconnectedGridColumns}
                onUnconnectedGridColumnsChange={gcpFilters.setUnconnectedGridColumns}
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
          search={dataSource === 'gcp' ? gcpFilters.search : initxFilters.search}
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
