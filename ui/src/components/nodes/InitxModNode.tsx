import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { INITX_NODE_COLORS, INITX_NODE_BG, INITX_NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function InitxModNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;

  return (
    <div style={{
      background: isDark ? INITX_NODE_BG_DARK.initxMod : INITX_NODE_BG.initxMod,
      borderLeft: `4px solid ${INITX_NODE_COLORS.initxMod}`,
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
      <div style={{ fontWeight: 700, fontSize: 11, color: INITX_NODE_COLORS.initxMod }}>
        {'\u2B21'} {data.name as string}
      </div>
      <div style={{ fontSize: 10, color: isDark ? '#94a3b8' : '#64748b' }}>
        v{data.version as string}
      </div>
    </div>
  );
}
