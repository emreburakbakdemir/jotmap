import { Handle, Position, type NodeProps } from 'reactflow';
import type { HealthCheck } from '../../types/topology';
import { NODE_COLORS, NODE_BG } from '../../utils/constants';

export function HealthCheckNode({ data }: NodeProps<HealthCheck & { dimmed?: boolean }>) {
  return (
    <div style={{
      background: NODE_BG.healthCheck,
      borderLeft: `4px solid ${NODE_COLORS.healthCheck}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 200,
      fontSize: 12,
      fontFamily: 'monospace',
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      opacity: data.dimmed ? 0.2 : 1,
      transition: 'opacity 0.2s',
    }}>
      <Handle type="target" position={Position.Left} />

      <div style={{ fontWeight: 700, marginBottom: 4, color: NODE_COLORS.healthCheck }}>
        ♥ {data.name}
      </div>
      <div style={{ color: '#64748b' }}>
        {data.protocol ?? '—'} : {data.port ?? '—'}
      </div>
      <div style={{ color: '#64748b' }}>
        Interval: {data.check_interval_sec ?? '—'}s / Timeout: {data.timeout_sec ?? '—'}s
      </div>
      <div style={{ color: '#94a3b8', marginTop: 4, fontSize: 11 }}>
        Healthy: {data.healthy_threshold ?? '—'} / Unhealthy: {data.unhealthy_threshold ?? '—'}
      </div>
    </div>
  );
}