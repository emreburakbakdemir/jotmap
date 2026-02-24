import { NODE_COLORS, STATUS_COLORS, THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';
import type {
  EmbeddedLoadBalancer,
  EmbeddedBackendService,
  EmbeddedInstanceGroup,
  Instance,
  HealthCheck,
} from '../types/topology';

export type ResourceType = 'lb' | 'backendService' | 'instanceGroup' | 'instance' | 'healthCheck';

export type ResourceData =
  | EmbeddedLoadBalancer
  | EmbeddedBackendService
  | EmbeddedInstanceGroup
  | Instance
  | HealthCheck;

export interface SelectedResource {
  type: ResourceType;
  data: ResourceData;
}

interface Field {
  label: string;
  value: string | number | null | undefined;
}

const TYPE_META: Record<ResourceType, { label: string; icon: string }> = {
  lb:             { label: 'Load Balancer',   icon: '⬡' },
  backendService: { label: 'Backend Service', icon: '◆' },
  instanceGroup:  { label: 'Instance Group',  icon: '▣' },
  instance:       { label: 'Instance',        icon: '●' },
  healthCheck:    { label: 'Health Check',    icon: '♥' },
};

function getFields(type: ResourceType, data: ResourceData): Field[] {
  const d = data as Record<string, unknown>;
  switch (type) {
    case 'lb':
      return [
        { label: 'ID',               value: d.id as number },
        { label: 'IP Address',       value: d.ip_address as string },
        { label: 'Type',             value: d.type as string },
        { label: 'Region',           value: d.region as string },
        { label: 'Backend Services', value: (d.backend_services as unknown[])?.length },
      ];
    case 'backendService':
      return [
        { label: 'ID',       value: d.id as number },
        { label: 'Protocol', value: d.protocol as string },
        { label: 'Type',     value: d.type as string },
        { label: 'Region',   value: d.region as string },
        { label: 'Backends',      value: (d.backends as unknown[])?.length },
        { label: 'Health Checks', value: (d.health_checks as unknown[])?.length },
      ];
    case 'instanceGroup':
      return [
        { label: 'ID',        value: d.id as number },
        { label: 'Zone',      value: d.zone as string },
        { label: 'Type',      value: d.type as string },
        { label: 'Size',      value: (d.size ?? d.target_size) as number },
        { label: 'Instances', value: (d.instances as unknown[])?.length },
      ];
    case 'instance':
      return [
        { label: 'ID',           value: d.id as number },
        { label: 'Zone',         value: d.zone as string },
        { label: 'Machine Type', value: d.machine_type as string },
        { label: 'Status',       value: d.status as string },
      ];
    case 'healthCheck':
      return [
        { label: 'ID',                  value: d.id as number },
        { label: 'Type',                value: d.type as string },
        { label: 'Region',              value: d.region as string },
        { label: 'Protocol',            value: d.protocol as string },
        { label: 'Port',                value: d.port as number },
        { label: 'Request Path',        value: d.request_path as string },
        { label: 'Check Interval',      value: d.check_interval_sec != null ? `${d.check_interval_sec}s` : null },
        { label: 'Timeout',             value: d.timeout_sec != null ? `${d.timeout_sec}s` : null },
        { label: 'Healthy Threshold',   value: d.healthy_threshold as number },
        { label: 'Unhealthy Threshold', value: d.unhealthy_threshold as number },
      ];
  }
}

function getHeaderColor(type: ResourceType, data: ResourceData): string {
  if (type === 'instance') {
    const status = (data as Record<string, unknown>).status as string;
    return STATUS_COLORS[status as keyof typeof STATUS_COLORS] ?? '#94a3b8';
  }
  return NODE_COLORS[type as keyof typeof NODE_COLORS] ?? '#94a3b8';
}

interface Props {
  selected: SelectedResource;
  onClose: () => void;
}

export function DetailPanel({ selected, onClose }: Props) {
  const { isDark }  = useTheme();
  const t           = isDark ? THEME.dark : THEME.light;
  const { type, data } = selected;
  const meta        = TYPE_META[type];
  const fields      = getFields(type, data);
  const headerColor = getHeaderColor(type, data);
  const name        = (data as Record<string, unknown>).name as string;

  return (
    <div style={{
      width: 320,
      height: '100vh',
      background: t.bg,
      borderLeft: `1px solid ${t.border}`,
      display: 'flex',
      flexDirection: 'column',
      fontFamily: 'monospace',
      flexShrink: 0,
      overflowY: 'auto',
    }}>
      {/* Header */}
      <div style={{
        borderTop: `4px solid ${headerColor}`,
        padding: '16px',
        position: 'relative',
        borderBottom: `1px solid ${t.border}`,
      }}>
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            background: 'none',
            border: 'none',
            fontSize: 18,
            cursor: 'pointer',
            color: t.textMuted,
            lineHeight: 1,
            padding: '2px 6px',
          }}
        >
          ×
        </button>
        <div style={{ fontSize: 15, fontWeight: 700, color: t.textPrimary, marginBottom: 4, paddingRight: 24 }}>
          {meta.icon} {name}
        </div>
        <div style={{ fontSize: 11, color: headerColor, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {meta.label}
        </div>
      </div>

      {/* Fields */}
      <div style={{ flex: 1 }}>
        {fields.map((field, i) => (
          <div key={field.label} style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            padding: '8px 16px',
            background: i % 2 === 0 ? t.surface : 'transparent',
            gap: 12,
          }}>
            <span style={{ fontSize: 12, color: t.textMuted, flexShrink: 0 }}>
              {field.label}
            </span>
            <span style={{
              fontSize: 12,
              color: field.label === 'Status'
                ? STATUS_COLORS[(field.value as string) as keyof typeof STATUS_COLORS] ?? t.textSecond
                : t.textSecond,
              fontWeight: field.label === 'Status' ? 600 : 400,
              textAlign: 'right',
              wordBreak: 'break-all',
            }}>
              {field.value != null && field.value !== '' ? field.value : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
