import { Handle, Position, type NodeProps } from 'reactflow';
import type { EmbeddedLoadBalancer } from '../../types/topology';
import { NODE_COLORS, NODE_BG } from '../../utils/constants';

export function LBNode({ data }: NodeProps<EmbeddedLoadBalancer & { dimmed?: boolean }>) {
  return (
    <div style={{
      background: NODE_BG.lb,
      borderLeft: `4px solid ${NODE_COLORS.lb}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 220,
      fontSize: 12,
      fontFamily: 'monospace',
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      opacity: data.dimmed ? 0.2 : 1,
      transition: 'opacity 0.2s',
    }}>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />

      <div style={{ fontWeight: 700, marginBottom: 4, color: NODE_COLORS.lb }}>
        ⬡ {data.name}
      </div>
      <div style={{ color: '#64748b' }}>
        IP: {data.ip_address ?? '—'}
      </div>
      <div style={{ color: '#64748b' }}>
        {data.type} / {data.region ?? '—'}
      </div>
      <div style={{ color: '#94a3b8', marginTop: 4, fontSize: 11 }}>
        BS: {data.backend_services?.length ?? 0} · HC: {data.health_checks?.length ?? 0}
      </div>
    </div>
  );
}