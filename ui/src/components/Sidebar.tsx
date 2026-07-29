import type { Topology } from '../types/topology';
import type { InitxTopology } from '../types/initx';
import type { DataSource } from '../App';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';
import type { UseTopologyHistoryResult } from '../hooks/useTopologyHistory';
import { NODE_COLORS, STATUS_COLORS, INITX_NODE_COLORS, THEME } from '../utils/constants';
import {
  type VisibleStatuses, countByStatus, statusFilterOrder, formatStatusLabel,
} from '../utils/instanceStatus';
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
}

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
}: Props) {
  const { isDark, toggleDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  const isGcp = dataSource === 'gcp';

  const statusCounts = countByStatus(topology);
  const statusOrder = statusFilterOrder(statusCounts);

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

      {/* Inventory */}
      <div style={{ padding: '12px 16px', borderBottom: `1px solid ${t.border}` }}>
        <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
          {isGcp ? 'Project Inventory' : 'initx Inventory'}
        </div>
        {isGcp && topology?.discovered_at && new Date(topology.discovered_at).getFullYear() > 1970 && (
          <div style={{ color: t.textMuted, fontSize: 11, marginBottom: 8 }}>
            Discovered {new Date(topology.discovered_at).toLocaleString(undefined, {
              year: 'numeric', month: 'short', day: 'numeric',
              hour: '2-digit', minute: '2-digit', hour12: false,
            })}
          </div>
        )}
        {isGcp && topology ? (
          <>
            {[
              // A project with nothing to report omits these lists entirely
              // (the API sends null, not []), so every count is defaulted.
              { label: 'Firewalls',        count: topology.firewalls?.length ?? 0,        color: NODE_COLORS.firewall },
              { label: 'Load Balancers',   count: topology.load_balancers?.length ?? 0,   color: NODE_COLORS.lb },
              { label: 'Backend Services', count: topology.backend_services?.length ?? 0, color: NODE_COLORS.backendService },
              { label: 'Instance Groups',  count: topology.instance_groups?.length ?? 0,  color: NODE_COLORS.instanceGroup },
              { label: 'Instances',        count: topology.instances?.length ?? 0,        color: '#64748b' },
              { label: 'Health Checks',    count: topology.health_checks?.length ?? 0,    color: NODE_COLORS.healthCheck },
            ].map(item => (
              <div key={item.label} style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '4px 0',
              }}>
                <span style={{ color: t.textSecond }}>{item.label}</span>
                <span style={{
                  color: item.color,
                  fontWeight: 600,
                  background: `${item.color}15`,
                  padding: '1px 8px',
                  borderRadius: 10,
                  fontSize: 11,
                }}>
                  {item.count}
                </span>
              </div>
            ))}
          </>
        ) : !isGcp && initxTopology ? (
          <>
            {[
              { label: 'Initx Rules',  count: initxTopology.initx_rules.length,  color: INITX_NODE_COLORS.initxRule },
              { label: 'Supervisors',  count: initxTopology.initx_rules.reduce((sum, r) => sum + (r.supervisor?.length ?? 0), 0), color: INITX_NODE_COLORS.initxSupervisor },
              { label: 'Pkgx Configs', count: initxTopology.pkgx_configs.length, color: INITX_NODE_COLORS.pkgxConfig },
              { label: 'Includes',     count: initxTopology.includes.length,    color: INITX_NODE_COLORS.initxInclude },
              { label: 'Mods',         count: initxTopology.pkgx_configs.reduce((sum, pc) => sum + (pc.mods?.length ?? 0), 0), color: INITX_NODE_COLORS.initxMod },
            ].map(item => (
              <div key={item.label} style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '4px 0',
              }}>
                <span style={{ color: t.textSecond }}>{item.label}</span>
                <span style={{
                  color: item.color,
                  fontWeight: 600,
                  background: `${item.color}15`,
                  padding: '1px 8px',
                  borderRadius: 10,
                  fontSize: 11,
                }}>
                  {item.count}
                </span>
              </div>
            ))}
          </>
        ) : null}
      </div>

      {/* Resource Type Filters */}
      <div style={{ padding: '12px 16px', borderBottom: isGcp ? `1px solid ${t.border}` : 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ color: t.textMuted, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Show Resource Types
          </div>
          {isGcp && (() => {
            const allOn = TYPE_FILTER_ITEMS.every(i => visibleTypes[i.key]);
            return (
              <button
                onClick={() => {
                  const next = {} as VisibleTypes;
                  TYPE_FILTER_ITEMS.forEach(i => { next[i.key] = !allOn; });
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
        {isGcp ? (
          TYPE_FILTER_ITEMS.map(item => (
            <div key={item.key}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '3px 0',
                cursor: 'pointer',
                color: visibleTypes[item.key] ? t.textSecond : t.textMuted,
              }}>
                <input
                  type="checkbox"
                  checked={visibleTypes[item.key]}
                  onChange={() => onVisibleTypesChange({ ...visibleTypes, [item.key]: !visibleTypes[item.key] })}
                  style={{ accentColor: item.color }}
                />
                <span style={{ color: visibleTypes[item.key] ? item.color : t.textMuted }}>{item.label}</span>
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
                      checked={checked}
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
          ))
        ) : (
          INITX_TYPE_FILTER_ITEMS.map(item => (
            <label key={item.key} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '3px 0',
              cursor: 'pointer',
              color: initxVisibleTypes[item.key] ? t.textSecond : t.textMuted,
            }}>
              <input
                type="checkbox"
                checked={initxVisibleTypes[item.key]}
                onChange={() => onInitxVisibleTypesChange({ ...initxVisibleTypes, [item.key]: !initxVisibleTypes[item.key] })}
                style={{ accentColor: item.color }}
              />
              <span style={{ color: initxVisibleTypes[item.key] ? item.color : t.textMuted }}>{item.label}</span>
            </label>
          ))
        )}
      </div>

    </div>
  );
}
