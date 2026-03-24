import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { INITX_NODE_COLORS, INITX_NODE_BG, INITX_NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function InitxIncludeNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;
  const source = data.source as string | undefined;

  return (
    <div style={{
      background: isDark ? INITX_NODE_BG_DARK.initxInclude : INITX_NODE_BG.initxInclude,
      borderLeft: `4px solid ${INITX_NODE_COLORS.initxInclude}`,
      borderRadius: 6,
      padding: '8px 12px',
      width: 190,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.08)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: isDark ? '#cbd5e1' : '#334155',
    }}>
      <Handle type="target" position={Position.Left} />
      <div style={{ fontWeight: 700, marginBottom: 2, color: INITX_NODE_COLORS.initxInclude, fontSize: 11 }}>
        {'\u2197'} {data.name as string}
      </div>
      {source && (
        <div style={{
          fontSize: 9,
          color: isDark ? '#64748b' : '#94a3b8',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {source}
        </div>
      )}
    </div>
  );
}
