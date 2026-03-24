import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { INITX_NODE_COLORS, INITX_NODE_BG, INITX_NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function InitxHostRuleNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;
  const runCount = (data.run as string[] | null)?.length ?? 0;

  return (
    <div style={{
      background: isDark ? INITX_NODE_BG_DARK.initxHostRule : INITX_NODE_BG.initxHostRule,
      borderLeft: `4px solid ${INITX_NODE_COLORS.initxHostRule}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 220,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.08)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: isDark ? '#cbd5e1' : '#334155',
    }}>
      <Handle type="target" position={Position.Left} style={{ visibility: 'hidden' }} />
      <Handle type="source" position={Position.Right} />
      <div style={{ fontWeight: 700, marginBottom: 4, color: INITX_NODE_COLORS.initxHostRule, fontSize: 12 }}>
        {'\u25C8'} {data.pattern as string}
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {(data.continue as boolean) && (
          <span style={{
            fontSize: 9,
            padding: '1px 5px',
            borderRadius: 3,
            background: `${INITX_NODE_COLORS.initxHostRule}20`,
            color: INITX_NODE_COLORS.initxHostRule,
            fontWeight: 600,
          }}>
            continue
          </span>
        )}
        {runCount > 0 && (
          <span style={{ fontSize: 10, color: isDark ? '#94a3b8' : '#64748b' }}>
            {runCount} script{runCount > 1 ? 's' : ''}
          </span>
        )}
      </div>
    </div>
  );
}
