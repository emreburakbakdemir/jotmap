import type { Node } from 'reactflow';
import { NODE_COLORS, STATUS_COLORS } from '../utils/constants';

interface Props {
  node: Node;
  onClose: () => void;
}

const TYPE_LABELS: Record<string, { label: string; icon: string }> = {
  lb:             { label: 'Load Balancer',   icon: '⬡' },
  backendService: { label: 'Backend Service', icon: '◆' },
  instanceGroup:  { label: 'Instance Group',  icon: '▣' },
  instance:       { label: 'Instance',        icon: '●' },
  healthCheck:    { label: 'Health Check',    icon: '♥' },
};

interface Field {
  label: string;
  value: string | number | null | undefined;
}

function getFields(node: Node): Field[] {
  const d = node.data;

  switch (node.type) {
    case 'lb':
      return [
        { label: 'ID',               value: d.id },
        { label: 'IP Address',       value: d.ip_address },
        { label: 'Type',             value: d.type },
        { label: 'Region',           value: d.region },
        { label: 'Backend Services', value: d.backend_services?.length },
        { label: 'Health Checks',    value: d.health_checks?.length },
      ];

    case 'backendService':
      return [
        { label: 'ID',       value: d.id },
        { label: 'Protocol', value: d.protocol },
        { label: 'Type',     value: d.type },
        { label: 'Region',   value: d.region },
        { label: 'Backends', value: d.backends?.length },
      ];

    case 'instanceGroup':
      return [
        { label: 'ID',        value: d.id },
        { label: 'Zone',      value: d.zone },
        { label: 'Type',      value: d.type },
        { label: 'Size',      value: d.size ?? d.target_size },
        { label: 'Instances', value: d.instances?.length },
      ];

    case 'instance':
      return [
        { label: 'ID',           value: d.id },
        { label: 'Zone',         value: d.zone },
        { label: 'Machine Type', value: d.machine_type },
        { label: 'Status',       value: d.status },
      ];

    case 'healthCheck':
      return [
        { label: 'ID',                value: d.id },
        { label: 'Type',              value: d.type },
        { label: 'Region',            value: d.region },
        { label: 'Protocol',          value: d.protocol },
        { label: 'Port',              value: d.port },
        { label: 'Request Path',      value: d.request_path },
        { label: 'Check Interval',    value: d.check_interval_sec != null ? `${d.check_interval_sec}s` : null },
        { label: 'Timeout',           value: d.timeout_sec != null ? `${d.timeout_sec}s` : null },
        { label: 'Healthy Threshold', value: d.healthy_threshold },
        { label: 'Unhealthy Threshold', value: d.unhealthy_threshold },
      ];

    default:
      return [];
  }
}

function getHeaderColor(node: Node): string {
  if (node.type === 'instance') {
    return STATUS_COLORS[node.data.status as keyof typeof STATUS_COLORS] ?? '#94a3b8';
  }
  return NODE_COLORS[node.type as keyof typeof NODE_COLORS] ?? '#94a3b8';
}

export function DetailPanel({ node, onClose }: Props) {
  const meta        = TYPE_LABELS[node.type ?? ''] ?? { label: 'Unknown', icon: '?' };
  const fields      = getFields(node);
  const headerColor = getHeaderColor(node);

  return (
    <div style={{
      position: 'fixed',
      right: 0,
      top: 0,
      height: '100vh',
      width: 320,
      background: '#ffffff',
      borderLeft: '1px solid #e2e8f0',
      zIndex: 10,
      overflowY: 'auto',
      fontFamily: 'monospace',
      display: 'flex',
      flexDirection: 'column',
    }}>

      {/* Header */}
      <div style={{
        borderTop: `4px solid ${headerColor}`,
        padding: '16px',
        position: 'relative',
        borderBottom: '1px solid #e2e8f0',
      }}>
        {/* Close button */}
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
            color: '#94a3b8',
            lineHeight: 1,
            padding: '2px 6px',
          }}
        >
          ×
        </button>

        {/* Title */}
        <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginBottom: 4, paddingRight: 24 }}>
          {meta.icon} {node.data.name}
        </div>
        <div style={{ fontSize: 11, color: headerColor, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {meta.label}
        </div>
      </div>

      {/* Fields */}
      <div style={{ flex: 1 }}>
        {fields.map((field, i) => (
          <div
            key={field.label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              padding: '8px 16px',
              background: i % 2 === 0 ? '#f8fafc' : 'transparent',
              gap: 12,
            }}
          >
            <span style={{ fontSize: 12, color: '#64748b', flexShrink: 0 }}>
              {field.label}
            </span>
            <span style={{
              fontSize: 12,
              color: '#334155',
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