import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { NODE_COLORS, NODE_BG, NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function InstanceGroupNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;

  return (
    <div style={{
      background: isDark ? NODE_BG_DARK.instanceGroup : NODE_BG.instanceGroup,
      borderLeft: `4px solid ${NODE_COLORS.instanceGroup}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 190,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.08)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: isDark ? '#cbd5e1' : '#334155',
    }}>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <div style={{ fontWeight: 700, marginBottom: 4, color: NODE_COLORS.instanceGroup, fontSize: 12 }}>
        {'\u25A3'} {data.name as string}
      </div>
      <div>{data.zone as string}</div>
      <div>{data.type as string}{data.size != null ? ` (${data.size})` : ''}</div>
    </div>
  );
}
