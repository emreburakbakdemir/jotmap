import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { NODE_BG, NODE_BG_DARK, STATUS_COLORS } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function InstanceNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;
  const status = data.status as string;
  const statusColor = STATUS_COLORS[status as keyof typeof STATUS_COLORS] ?? '#64748b';

  return (
    <div style={{
      background: isDark ? NODE_BG_DARK.instance : NODE_BG.instance,
      borderLeft: `4px solid ${statusColor}`,
      borderRadius: 6,
      padding: '8px 12px',
      width: 180,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.08)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: isDark ? '#cbd5e1' : '#334155',
    }}>
      <Handle type="target" position={Position.Left} />
      <div style={{ fontWeight: 700, marginBottom: 2, fontSize: 11 }}>
        {'\u25CF'} {data.name as string}
      </div>
      <div style={{ color: statusColor, fontWeight: 600 }}>{status}</div>
      {(data.initx as { registry?: string } | undefined)?.registry && (
        <div style={{
          fontSize: 9,
          marginTop: 3,
          color: isDark ? '#94a3b8' : '#64748b',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {(data.initx as { registry: string }).registry}
        </div>
      )}
    </div>
  );
}
