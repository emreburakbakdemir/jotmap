import type { Topology } from '../types/topology';
import { NODE_COLORS, STATUS_COLORS } from '../utils/constants';

const AVAILABLE_PROJECTS = ['jotform-rds'];

export interface VisibleTypes {
  lb: boolean;
  backendService: boolean;
  instanceGroup: boolean;
  instance: boolean;
  healthCheck: boolean;
}

export interface VisibleStatuses {
  RUNNING: boolean;
  STOPPED: boolean;
  TERMINATED: boolean;
}

interface Props {
  topology:                     Topology;
  selectedProject:              string;
  onProjectChange:              (project: string) => void;
  search:                       string;
  onSearchChange:               (value: string) => void;
  visibleTypes:                 VisibleTypes;
  onVisibleTypesChange:         (types: VisibleTypes) => void;
  visibleStatuses:              VisibleStatuses;
  onVisibleStatusesChange:      (statuses: VisibleStatuses) => void;
}

const TYPE_FILTER_ITEMS: { key: keyof VisibleTypes; label: string; icon: string; color: string }[] = [
  { key: 'lb',             label: 'Load Balancers',   icon: '⬡', color: NODE_COLORS.lb },
  { key: 'backendService', label: 'Backend Services', icon: '◆', color: NODE_COLORS.backendService },
  { key: 'instanceGroup',  label: 'Instance Groups',  icon: '▣', color: NODE_COLORS.instanceGroup },
  { key: 'instance',       label: 'Instances',        icon: '●', color: '#64748b' },
  { key: 'healthCheck',    label: 'Health Checks',    icon: '♥', color: NODE_COLORS.healthCheck },
];

const STATUS_FILTER_ITEMS: { key: keyof VisibleStatuses; label: string; color: string }[] = [
  { key: 'RUNNING',    label: 'Running',    color: STATUS_COLORS.RUNNING },
  { key: 'STOPPED',    label: 'Stopped',    color: STATUS_COLORS.STOPPED },
  { key: 'TERMINATED', label: 'Terminated', color: STATUS_COLORS.TERMINATED },
];

export function Sidebar({
  topology,
  selectedProject,
  onProjectChange,
  search,
  onSearchChange,
  visibleTypes,
  onVisibleTypesChange,
  visibleStatuses,
  onVisibleStatusesChange,
}: Props) {
  const counts = {
    loadBalancers:   topology.load_balancers.length,
    backendServices: topology.backend_services.length,
    instanceGroups:  topology.instance_groups.length,
    instances:       topology.instances.length,
    healthChecks:    topology.health_checks.length,
  };

  return (
    <div style={{
      width: 240,
      height: '100vh',
      background: '#ffffff',
      borderRight: '1px solid #e2e8f0',
      display: 'flex',
      flexDirection: 'column',
      fontFamily: 'monospace',
      fontSize: 12,
      flexShrink: 0,
      overflowY: 'auto',
    }}>
      {/* Header */}
      <div style={{ padding: '16px', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', marginBottom: 4 }}>
          JotMap
        </div>
        <div style={{ color: '#94a3b8', fontSize: 11 }}>Topology Explorer</div>
      </div>

      {/* Project Selector */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
          Project
        </div>
        <select
          value={selectedProject}
          onChange={e => onProjectChange(e.target.value)}
          style={{
            width: '100%',
            padding: '6px 8px',
            fontSize: 12,
            fontFamily: 'monospace',
            border: '1px solid #e2e8f0',
            borderRadius: 4,
            background: '#f8fafc',
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          {AVAILABLE_PROJECTS.map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {/* Search */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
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
            border: '1px solid #e2e8f0',
            borderRadius: 4,
            background: '#f8fafc',
            color: '#334155',
            boxSizing: 'border-box',
          }}
        />
      </div>

      {/* Resource Counts */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
          Project Inventory
        </div>
        {[
          { label: 'Load Balancers',   count: counts.loadBalancers,   color: NODE_COLORS.lb },
          { label: 'Backend Services', count: counts.backendServices, color: NODE_COLORS.backendService },
          { label: 'Instance Groups',  count: counts.instanceGroups,  color: NODE_COLORS.instanceGroup },
          { label: 'Instances',        count: counts.instances,       color: '#64748b' },
          { label: 'Health Checks',    count: counts.healthChecks,    color: NODE_COLORS.healthCheck },
        ].map(item => (
          <div key={item.label} style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '4px 0',
          }}>
            <span style={{ color: '#475569' }}>{item.label}</span>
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
      </div>

      {/* Resource Type Filters */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
          Show Resource Types
        </div>
        {TYPE_FILTER_ITEMS.map(item => (
          <label key={item.key} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '3px 0',
            cursor: 'pointer',
            color: visibleTypes[item.key] ? '#334155' : '#94a3b8',
          }}>
            <input
              type="checkbox"
              checked={visibleTypes[item.key]}
              onChange={() => onVisibleTypesChange({ ...visibleTypes, [item.key]: !visibleTypes[item.key] })}
              style={{ accentColor: item.color }}
            />
            <span style={{ color: item.color, fontSize: 13 }}>{item.icon}</span>
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      {/* VM Status Filters */}
      <div style={{ padding: '12px 16px' }}>
        <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
          VM Status
        </div>
        {STATUS_FILTER_ITEMS.map(item => (
          <label key={item.key} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '3px 0',
            cursor: 'pointer',
            color: visibleStatuses[item.key] ? '#334155' : '#94a3b8',
          }}>
            <input
              type="checkbox"
              checked={visibleStatuses[item.key]}
              onChange={() => onVisibleStatusesChange({ ...visibleStatuses, [item.key]: !visibleStatuses[item.key] })}
              style={{ accentColor: item.color }}
            />
            <span style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: item.color,
              display: 'inline-block',
            }} />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
