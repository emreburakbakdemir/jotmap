import type { NodeProps } from '@xyflow/react';
import { STATUS_COLORS } from '../../utils/constants';
import { formatStatusLabel } from '../../utils/instanceStatus';
import { useTheme } from '../../utils/theme';

// A label above a block of unconnected instances sharing one status. Purely
// decorative: it carries no handles and is neither selectable nor draggable,
// so it never takes part in edges, dimming or the detail panel.
export function StatusGroupNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const status = data.status as string;
  const count = data.count as number;
  const color = STATUS_COLORS[status as keyof typeof STATUS_COLORS] ?? '#94a3b8';
  const muted = isDark ? '#64748b' : '#94a3b8';

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      height: '100%',
      borderBottom: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
      paddingBottom: 6,
      pointerEvents: 'none',
      userSelect: 'none',
    }}>
      <span style={{
        width: 10,
        height: 10,
        borderRadius: '50%',
        background: color,
        flexShrink: 0,
      }} />
      <span style={{
        color,
        fontSize: 13,
        fontWeight: 700,
        fontFamily: 'monospace',
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
      }}>
        {formatStatusLabel(status)}
      </span>
      <span style={{ color: muted, fontSize: 12, fontFamily: 'monospace' }}>
        {count}
      </span>
    </div>
  );
}
