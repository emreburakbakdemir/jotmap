import { Handle, Position, type NodeProps } from 'reactflow';
import type { Instance } from '../../types/topology';
import { STATUS_COLORS, NODE_BG } from '../../utils/constants';

export function InstanceNode({ data }: NodeProps<Instance & { dimmed?: boolean }>) {
  const borderColor = STATUS_COLORS[data.status as keyof typeof STATUS_COLORS] ?? '#94a3b8';

  return (
    <div style={{
      background: NODE_BG.instance,
      borderLeft: `4px solid ${borderColor}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 180,
      fontSize: 12,
      fontFamily: 'monospace',
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      opacity: data.dimmed ? 0.2 : 1,
      transition: 'opacity 0.2s',
    }}>
      <Handle type="target" position={Position.Left} />

      <div style={{ fontWeight: 700, marginBottom: 4, color: '#334155' }}>
        ● {data.name}
      </div>
      <div style={{ color: '#64748b' }}>
        {data.machine_type ?? '—'}
      </div>
      <div style={{ color: '#64748b' }}>
        {data.zone}
      </div>
      <div style={{ marginTop: 4 }}>
        <span style={{
          fontSize: 10,
          fontWeight: 600,
          color: borderColor,
          background: `${borderColor}18`,
          padding: '1px 6px',
          borderRadius: 3,
        }}>
          ● {data.status}
        </span>
      </div>
    </div>
  );
}