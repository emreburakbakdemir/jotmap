import type { Topology } from '../types/topology';
import type { InitxTopology } from '../types/initx';
import type { DataSource } from '../App';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';
import type { UseTopologyHistoryResult } from '../hooks/useTopologyHistory';
import type { UseInitxTopologyResult } from '../hooks/useInitxTopology';
import { NODE_COLORS, STATUS_COLORS, INITX_NODE_COLORS, THEME } from '../utils/constants';
import {
  type VisibleStatuses, countByStatus, statusFilterOrder, formatStatusLabel,
} from '../utils/instanceStatus';
import { countByType, countByInitxType } from '../utils/resourceTypes';
import { useTheme } from '../utils/theme';

function formatHistoryTimestamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
}

export interface VisibleTypes {
  firewall: boolean;
  lb: boolean;
  backendService: boolean;
  instanceGroup: boolean;
  instance: boolean;
  healthCheck: boolean;
}

export type { VisibleStatuses } from '../utils/instanceStatus';

interface Props {
  dataSource:                   DataSource;
  onDataSourceChange:           (source: DataSource) => void;
  topology:                     Topology | null;
  initxTopology:                InitxTopology | null;
  activeProject:                string;
  search:                       string;
  onSearchChange:               (value: string) => void;
  visibleTypes:                 VisibleTypes;
  onVisibleTypesChange:         (types: VisibleTypes) => void;
  visibleStatuses:              VisibleStatuses;
  onVisibleStatusesChange:      (statuses: VisibleStatuses) => void;
  initxVisibleTypes:            InitxVisibleTypes;
  onInitxVisibleTypesChange:    (types: InitxVisibleTypes) => void;
  history:                      UseTopologyHistoryResult;
  initx:                        UseInitxTopologyResult;
  correlateWith:                string | null;
  onCorrelateWithChange:        (name: string | null) => void;
  hasDiscovery:                 boolean;
  onGoToInitx:                  () => void;
}

// Each row is both an inventory count and a visibility toggle. Counts come
// from the shared helpers so the list/graph views apply the same notion of
// "this type is empty" that the sidebar draws.
const TYPE_FILTER_ITEMS: { key: keyof VisibleTypes; label: string; color: string }[] = [
  { key: 'firewall',       label: 'Firewalls',        color: NODE_COLORS.firewall },
  { key: 'lb',             label: 'Load Balancers',   color: NODE_COLORS.lb },
  { key: 'backendService', label: 'Backend Services', color: NODE_COLORS.backendService },
  { key: 'instanceGroup',  label: 'Instance Groups',  color: NODE_COLORS.instanceGroup },
  { key: 'instance',       label: 'Instances',        color: '#64748b' },
  { key: 'healthCheck',    label: 'Health Checks',    color: NODE_COLORS.healthCheck },
];

const INITX_TYPE_FILTER_ITEMS: { key: keyof InitxVisibleTypes; label: string; color: string }[] = [
  { key: 'initxRule',       label: 'Initx Rules',  color: INITX_NODE_COLORS.initxRule },
  { key: 'initxSupervisor', label: 'Supervisors',  color: INITX_NODE_COLORS.initxSupervisor },
  { key: 'pkgxConfig',      label: 'Pkgx Configs', color: INITX_NODE_COLORS.pkgxConfig },
  { key: 'initxInclude',    label: 'Includes',     color: INITX_NODE_COLORS.initxInclude },
  { key: 'initxMod',        label: 'Mods',         color: INITX_NODE_COLORS.initxMod },
];

export function Sidebar({
  dataSource,
  onDataSourceChange,
  topology,
  initxTopology,
  activeProject,
  search,
  onSearchChange,
  visibleTypes,
  onVisibleTypesChange,
  visibleStatuses,
  onVisibleStatusesChange,
  initxVisibleTypes,
  onInitxVisibleTypesChange,
  history,
  initx,
  correlateWith,
  onCorrelateWithChange,
  hasDiscovery,
  onGoToInitx,
}: Props) {
  const { isDark, toggleDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  const isGcp = dataSource === 'gcp';

  const statusCounts = countByStatus(topology);
  const statusOrder = statusFilterOrder(statusCounts);

  // Counts drive both the inventory badges and which rows dim. Before any
  // discovery there is no topology, so nothing is treated as empty and every
  // toggle stays usable — a filter set survives into the next discovery.
  const typeCounts = countByType(topology);
  const initxTypeCounts = countByInitxType(initxTopology);
  const hasCounts = isGcp ? topology !== null : initxTopology !== null;

  return (
    <div style={{
      width: 240,
      height: '100vh',
      background: t.bg,
      borderRight: `1px solid ${t.border}`,
      display: 'flex',
      flexDirection: 'column',
      fontFamily: 'monospace',
      fontSize: 12,
      flexShrink: 0,
      overflowY: 'auto',
    }}>
      {/* Header */}
      <div style={{ padding: '16px', borderBottom: `1px solid ${t.border}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: t.textPrimary, marginBottom: 4 }}>
            JotMap
          </div>
          <div style={{ color: t.textMuted, fontSize: 11 }}>Topology Explorer</div>
        </div>
        <button
          onClick={toggleDark}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: 16,
            padding: '4px',
            color: t.textMuted,
          }}
        >
          {isDark ? '☀' : '🌙'}
        </button>
      </div>

      {/* Data Source Switcher */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${t.border}` }}>
        {(['gcp', 'initx'] as DataSource[]).map(source => (
          <button
            key={source}
            onClick={() => onDataSourceChange(source)}
            style={{
              flex: 1,
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: dataSource === source
                ? '2px solid #3b82f6'
                : '2px solid transparent',
              color: dataSource === source ? t.textPrimary : t.textMuted,
              fontWeight: dataSource === source ? 700 : 400,
              cursor: 'pointer',
              fontFamily: 'monospace',
              fontSize: 12,
              letterSpacing: '0.5px',
              textTransform: 'uppercase',
            }}
          >
            {source}
          </button>
        ))}
      </div>

      {/* GCP: Active Project — read from the loaded topology, not selectable.
          The server holds one topology at a time, so this reflects whichever
          project was discovered most recently. */}
      {isGcp && (
        <div style={{ padding: '12px 16px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            Project
          </div>
          <div
            title={activeProject || undefined}
            style={{
              padding: '6px 8px',
              fontSize: 12,
              fontFamily: 'monospace',
              border: `1px solid ${t.border}`,
              borderRadius: 4,
              background: t.inputBg,
              color: activeProject ? t.inputText : t.textMuted,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {activeProject || 'none discovered'}
          </div>
        </div>
      )}

      {/* GCP: Discovery History */}
      {isGcp && (
        <div style={{ padding: '12px 16px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            Discovery History
          </div>
          <select
            value={history.selectedId ?? 'latest'}
            onChange={e => history.selectEntry(e.target.value === 'latest' ? null : e.target.value)}
            style={{
              width: '100%',
              padding: '6px 8px',
              fontSize: 12,
              fontFamily: 'monospace',
              border: `1px solid ${t.border}`,
              borderRadius: 4,
              background: t.inputBg,
              color: t.inputText,
              cursor: 'pointer',
            }}
          >
            <option value="latest">Latest (live)</option>
            {history.isPinnedEvicted && history.selectedId && (
              <option value={history.selectedId}>
                {topology?.project_id ? `${topology.project_id} — ` : ''}
                {formatHistoryTimestamp(topology?.discovered_at ?? '')} (no longer retained)
              </option>
            )}
            {history.entries.map(e => (
              <option key={e.id} value={e.id}>
                {e.project_id ? `${e.project_id} — ` : ''}{formatHistoryTimestamp(e.discovered_at)}
              </option>
            ))}
          </select>
          {/* Confirms which snapshot the list/graph are actually showing —
              without it a pinned discovery is indistinguishable from live. */}
          {history.selectedId && !history.pinnedLoading && topology && (
            <div style={{
              fontSize: 10, color: t.textSecond, marginTop: 6,
              background: `${t.inputBg}`, border: `1px solid ${t.border}`,
              borderRadius: 4, padding: '5px 8px', lineHeight: 1.5,
            }}>
              <div style={{ color: t.textMuted }}>Viewing snapshot</div>
              <div style={{ fontWeight: 700, color: t.textPrimary, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {topology.project_id}
              </div>
              <div>{formatHistoryTimestamp(topology.discovered_at)}</div>
            </div>
          )}
          {history.pinnedLoading && (
            <div style={{ fontSize: 10, color: t.textMuted, marginTop: 4 }}>Loading...</div>
          )}
          {history.pinnedError && (
            <div style={{ fontSize: 10, color: '#ef4444', marginTop: 4 }}>{history.pinnedError}</div>
          )}
          {history.isPinnedEvicted && (
            <div style={{
              fontSize: 10, color: '#f59e0b', marginTop: 6,
              background: '#f59e0b15', border: '1px solid #f59e0b40',
              borderRadius: 4, padding: '5px 8px', lineHeight: 1.4,
            }}>
              Viewing a discovery no longer kept in history — switching to another entry will lose it for good.
            </div>
          )}
        </div>
      )}

      {/* GCP: Correlation target. Enriches instances with the matching initx
          rules; computed per request, so the stored snapshot is never changed. */}
      {isGcp && (
        <div style={{ padding: '12px 16px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            Correlate With initx
          </div>
          {initx.saved.length === 0 ? (
            <div style={{ fontSize: 10, color: t.textMuted, lineHeight: 1.5 }}>
              No initx configs saved yet.{' '}
              <button
                onClick={onGoToInitx}
                style={{
                  background: 'none', border: 'none', padding: 0,
                  color: '#3b82f6', cursor: 'pointer',
                  fontFamily: 'monospace', fontSize: 10, textDecoration: 'underline',
                }}
              >
                Add one in the initx tab
              </button>
              {' '}to correlate.
            </div>
          ) : (
            <>
              <select
                value={correlateWith ?? ''}
                onChange={e => onCorrelateWithChange(e.target.value || null)}
                style={{
                  width: '100%', padding: '6px 8px', fontSize: 12, fontFamily: 'monospace',
                  border: `1px solid ${t.border}`, borderRadius: 4,
                  background: t.inputBg, color: t.inputText, cursor: 'pointer',
                }}
              >
                <option value="">None (uncorrelated)</option>
                {initx.saved.map(e => (
                  <option key={e.name} value={e.name}>{e.name}</option>
                ))}
              </select>
              {correlateWith && !hasDiscovery && (
                <div style={{ fontSize: 10, color: '#f59e0b', marginTop: 6, lineHeight: 1.4 }}>
                  No GCP discovery to correlate with — run discovery first.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* initx: which saved config is loaded. Without this the config can only
          be chosen from the empty state, so a loaded one could not be changed. */}
      {!isGcp && (
        <div style={{ padding: '12px 16px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            initx Config
          </div>
          <select
            value={initx.activeSaved ?? ''}
            disabled={initx.configuring || initx.saved.length === 0}
            onChange={e => { if (e.target.value) initx.selectSaved(e.target.value); }}
            style={{
              width: '100%', padding: '6px 8px', fontSize: 12, fontFamily: 'monospace',
              border: `1px solid ${t.border}`, borderRadius: 4,
              background: t.inputBg, color: t.inputText,
              cursor: initx.saved.length === 0 ? 'default' : 'pointer',
            }}
          >
            {/* A config loaded by path is not in the saved list, so without an
                entry of its own the dropdown would read as if nothing were
                loaded at all. */}
            {initx.configured && !initx.activeSaved
              ? <option value="">(unsaved config)</option>
              : initx.saved.length === 0
                ? <option value="">No saved configs</option>
                : <option value="">Select a config…</option>}
            {initx.saved.map(e => (
              <option key={e.name} value={e.name}>{e.name}</option>
            ))}
          </select>

          {/* Which file is actually loaded — the dropdown only ever shows a
              name, and an unsaved config has none. */}
          {initx.configuredPath && (
            <div
              title={initx.configuredPath}
              style={{
                fontSize: 10, color: t.textMuted, marginTop: 6,
                background: t.inputBg, border: `1px solid ${t.border}`,
                borderRadius: 4, padding: '5px 8px', lineHeight: 1.4,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                direction: 'rtl', textAlign: 'left',
              }}
            >
              {initx.configuredPath}
            </div>
          )}

          {/* Adding a config has to work with one already loaded — otherwise
              the only route in is the empty state, which a loaded config hides. */}
          <label style={{
            display: 'block', width: '100%', marginTop: 6, padding: '5px 8px',
            background: 'transparent', color: t.textSecond,
            border: `1px solid ${t.border}`, borderRadius: 4,
            cursor: initx.configuring ? 'default' : 'pointer',
            opacity: initx.configuring ? 0.6 : 1,
            fontFamily: 'monospace', fontSize: 10, textAlign: 'center', boxSizing: 'border-box',
          }}>
            ⬆ Upload another initx.yml
            <input
              type="file"
              accept=".yml,.yaml"
              disabled={initx.configuring}
              style={{ display: 'none' }}
              onChange={e => {
                const file = e.target.files?.[0];
                // Reset so picking the same file again still fires a change.
                e.target.value = '';
                if (file) initx.uploadConfig(file);
              }}
            />
          </label>

          <button
            onClick={() => {
              const path = window.prompt(
                'Path to an initx.yml on the machine running jotmap.\n\n' +
                'Absolute, or relative to the directory the server was started from.',
                '',
              );
              if (path?.trim()) initx.configure(path.trim());
            }}
            disabled={initx.configuring}
            style={{
              width: '100%', marginTop: 6, padding: '5px 8px',
              background: 'transparent', color: t.textSecond,
              border: `1px solid ${t.border}`, borderRadius: 4,
              cursor: initx.configuring ? 'default' : 'pointer',
              opacity: initx.configuring ? 0.6 : 1,
              fontFamily: 'monospace', fontSize: 10,
            }}
          >
            + Load from server path
          </button>

          {/* Loaded from a path or upload but not yet in the list — offer to keep it. */}
          {initx.configured && !initx.activeSaved && initx.configuredPath && (
            <button
              onClick={() => {
                const name = window.prompt('Save this config as:', '');
                if (name?.trim()) initx.saveCurrent(name.trim(), initx.configuredPath!);
              }}
              style={{
                width: '100%', marginTop: 6, padding: '5px 8px',
                background: 'transparent', color: t.textSecond,
                border: `1px solid ${t.border}`, borderRadius: 4, cursor: 'pointer',
                fontFamily: 'monospace', fontSize: 10,
              }}
            >
              + Save current as preset
            </button>
          )}

          {initx.activeSaved && !initx.saved.find(e => e.name === initx.activeSaved)?.readonly && (
            <button
              onClick={() => {
                if (window.confirm(`Delete saved config "${initx.activeSaved}"?`)) {
                  initx.deleteSaved(initx.activeSaved!);
                }
              }}
              style={{
                width: '100%', marginTop: 6, padding: '5px 8px',
                background: 'transparent', color: '#ef4444',
                border: `1px solid ${t.border}`, borderRadius: 4, cursor: 'pointer',
                fontFamily: 'monospace', fontSize: 10,
              }}
            >
              Delete "{initx.activeSaved}"
            </button>
          )}

          <label style={{
            display: 'flex', alignItems: 'center', gap: 8, marginTop: 10,
            fontSize: 10, color: t.textSecond, cursor: 'pointer', lineHeight: 1.4,
          }}>
            <input
              type="checkbox"
              checked={initx.autoCorrelate}
              onChange={e => initx.setAutoCorrelate(e.target.checked)}
              style={{ accentColor: '#3b82f6' }}
            />
            Auto-correlate with latest discovery
          </label>
          {initx.autoCorrelate && !hasDiscovery && (
            <div style={{ fontSize: 10, color: '#f59e0b', marginTop: 6, lineHeight: 1.4 }}>
              No GCP discovery to correlate with — run discovery first.
            </div>
          )}

          {initx.configureError && (
            <div style={{ fontSize: 10, color: '#ef4444', marginTop: 6, lineHeight: 1.4 }}>
              {initx.configureError}
            </div>
          )}
        </div>
      )}

      {/* Search */}
      <div style={{ padding: '12px 16px', borderBottom: `1px solid ${t.border}` }}>
        <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
          Search
        </div>
        <input
          type="text"
          placeholder="Filter by name..."
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          style={{
            width: '100%',
            padding: '6px 8px',
            fontSize: 12,
            fontFamily: 'monospace',
            border: `1px solid ${t.border}`,
            borderRadius: 4,
            background: t.inputBg,
            color: t.inputText,
            boxSizing: 'border-box',
          }}
        />
      </div>

      {/* Inventory — resource types double as the visibility filters, so the
          count and its checkbox are one row rather than two mirrored lists. */}
      <div style={{ padding: '12px 16px', borderBottom: isGcp ? `1px solid ${t.border}` : 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {isGcp ? 'Project Inventory' : 'initx Inventory'}
          </div>
          {isGcp && (() => {
            // Judged only on types the project actually has, since empty ones
            // render blank and disabled — counting them would let the label say
            // "deselect all" while every tickable box is already blank.
            const togglable = TYPE_FILTER_ITEMS.filter(i => !hasCounts || typeCounts[i.key] > 0);
            const allOn = togglable.length > 0 && togglable.every(i => visibleTypes[i.key]);
            return (
              <button
                onClick={() => {
                  const next = { ...visibleTypes };
                  togglable.forEach(i => { next[i.key] = !allOn; });
                  onVisibleTypesChange(next);
                }}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 10, color: t.textMuted, padding: 0, fontFamily: 'monospace',
                }}
              >
                {allOn ? 'deselect all' : 'select all'}
              </button>
            );
          })()}
        </div>
        {isGcp && topology?.discovered_at && new Date(topology.discovered_at).getFullYear() > 1970 && (
          <div style={{ color: t.textMuted, fontSize: 11, marginBottom: 8 }}>
            Discovered {new Date(topology.discovered_at).toLocaleString(undefined, {
              year: 'numeric', month: 'short', day: 'numeric',
              hour: '2-digit', minute: '2-digit', hour12: false,
            })}
          </div>
        )}
        {isGcp ? (
          TYPE_FILTER_ITEMS.map(item => {
            const count = hasCounts ? typeCounts[item.key] : null;
            // A type the project has none of is dimmed and its toggle disabled:
            // there is nothing for it to show or hide, matching how the nested
            // status rows treat a status with no instances.
            const empty = count === 0;
            return (
            <div key={item.key}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '3px 0',
                cursor: empty ? 'default' : 'pointer',
                opacity: empty ? 0.4 : 1,
                color: visibleTypes[item.key] ? t.textSecond : t.textMuted,
              }}>
                <input
                  type="checkbox"
                  // An empty type shows blank regardless of its stored flag:
                  // there is nothing to show, so a tick would imply otherwise.
                  // The flag itself is left alone, so the row returns to its
                  // previous state if a later discovery finds resources.
                  checked={!empty && visibleTypes[item.key]}
                  disabled={empty}
                  onChange={() => onVisibleTypesChange({ ...visibleTypes, [item.key]: !visibleTypes[item.key] })}
                  style={{ accentColor: item.color }}
                />
                <span style={{ color: visibleTypes[item.key] ? item.color : t.textMuted }}>{item.label}</span>
                {count !== null && (
                  <span style={{
                    marginLeft: 'auto',
                    color: count === 0 ? t.textMuted : item.color,
                    fontWeight: 600,
                    background: count === 0 ? 'none' : `${item.color}15`,
                    padding: '1px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                  }}>
                    {count}
                  </span>
                )}
              </label>

              {/* Status breakdown nests under Instances: it only narrows which
                  instances show, so it is meaningless with instances hidden and
                  disabled along with any status the project has none of. */}
              {item.key === 'instance' && statusOrder.map(status => {
                const count = statusCounts[status] ?? 0;
                const color = STATUS_COLORS[status as keyof typeof STATUS_COLORS] ?? '#94a3b8';
                const disabled = !visibleTypes.instance || count === 0;
                const checked = visibleStatuses[status] !== false;
                return (
                  <label key={status} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '2px 0 2px 24px',
                    cursor: disabled ? 'default' : 'pointer',
                    opacity: disabled ? 0.4 : 1,
                    color: checked ? t.textSecond : t.textMuted,
                  }}>
                    <input
                      type="checkbox"
                      // Blank when the project has none of this status, for the
                      // same reason as the type rows above. Being dimmed merely
                      // because instances are hidden keeps its tick, so the
                      // selection is still legible when instances come back.
                      checked={count > 0 && checked}
                      disabled={disabled}
                      onChange={() => onVisibleStatusesChange({ ...visibleStatuses, [status]: !checked })}
                      style={{ accentColor: color }}
                    />
                    <span style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: color,
                      display: 'inline-block',
                      flexShrink: 0,
                    }} />
                    <span style={{ fontSize: 12 }}>{formatStatusLabel(status)}</span>
                    <span style={{
                      marginLeft: 'auto',
                      color: count === 0 ? t.textMuted : color,
                      fontWeight: 600,
                      background: count === 0 ? 'none' : `${color}15`,
                      padding: '1px 8px',
                      borderRadius: 10,
                      fontSize: 11,
                    }}>
                      {count}
                    </span>
                  </label>
                );
              })}
            </div>
            );
          })
        ) : (
          INITX_TYPE_FILTER_ITEMS.map(item => {
            const count = hasCounts ? initxTypeCounts[item.key] : null;
            const empty = count === 0;
            return (
            <label key={item.key} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '3px 0',
              cursor: empty ? 'default' : 'pointer',
              opacity: empty ? 0.4 : 1,
              color: initxVisibleTypes[item.key] ? t.textSecond : t.textMuted,
            }}>
              <input
                type="checkbox"
                checked={!empty && initxVisibleTypes[item.key]}
                disabled={empty}
                onChange={() => onInitxVisibleTypesChange({ ...initxVisibleTypes, [item.key]: !initxVisibleTypes[item.key] })}
                style={{ accentColor: item.color }}
              />
              <span style={{ color: initxVisibleTypes[item.key] ? item.color : t.textMuted }}>{item.label}</span>
              {count !== null && (
                <span style={{
                  marginLeft: 'auto',
                  color: count === 0 ? t.textMuted : item.color,
                  fontWeight: 600,
                  background: count === 0 ? 'none' : `${item.color}15`,
                  padding: '1px 8px',
                  borderRadius: 10,
                  fontSize: 11,
                }}>
                  {count}
                </span>
              )}
            </label>
            );
          })
        )}
      </div>

    </div>
  );
}
