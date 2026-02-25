import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { NODE_COLORS, NODE_BG, NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function HealthCheckNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;

  return (
    <div style={{
      background: isDark ? NODE_BG_DARK.healthCheck : NODE_BG.healthCheck,
      borderLeft: `4px solid ${NODE_COLORS.healthCheck}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 200,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.08)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: isDark ? '#cbd5e1' : '#334155',
    }}>
      <Handle type="target" position={Position.Left} />
      <div style={{ fontWeight: 700, marginBottom: 4, color: NODE_COLORS.healthCheck, fontSize: 12 }}>
        {'\u2665'} {data.name as string}
      </div>
      <div>{data.protocol as string ?? '—'} : {data.port != null ? String(data.port) : '—'}</div>
      <div>{data.request_path as string ?? '/'}</div>
    </div>
  );
}
