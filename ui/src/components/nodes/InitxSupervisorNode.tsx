import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { INITX_NODE_COLORS, INITX_NODE_BG, INITX_NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function InitxSupervisorNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;
  const remove = data.remove as boolean;
  const borderColor = remove ? '#ef4444' : INITX_NODE_COLORS.initxSupervisor;

  return (
    <div style={{
      background: isDark ? INITX_NODE_BG_DARK.initxSupervisor : INITX_NODE_BG.initxSupervisor,
      borderLeft: `4px solid ${borderColor}`,
      borderRadius: 6,
      padding: '8px 12px',
      width: 170,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.08)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: isDark ? '#cbd5e1' : '#334155',
    }}>
      <Handle type="target" position={Position.Left} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontWeight: 700, fontSize: 11, color: borderColor }}>
          {'\u25B8'} {data.name as string}
        </span>
        {remove && (
          <span style={{
            fontSize: 9,
            padding: '1px 5px',
            borderRadius: 3,
            background: '#ef444420',
            color: '#ef4444',
            fontWeight: 600,
          }}>
            rm
          </span>
        )}
      </div>
    </div>
  );
}
