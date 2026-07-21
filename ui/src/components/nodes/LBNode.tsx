import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { NODE_COLORS, NODE_BG, NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function LBNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;
  const muted = isDark ? '#64748b' : '#94a3b8';
  const text  = isDark ? '#cbd5e1' : '#334155';

  return (
    <div style={{
      background: isDark ? NODE_BG_DARK.lb : NODE_BG.lb,
      borderTop: `4px solid ${NODE_COLORS.lb}`,
      borderRadius: 6,
      width: 240,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 2px 8px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.10)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: text,
      overflow: 'hidden',
    }}>
      <Handle type="target" position={Position.Top} style={{ visibility: 'hidden' }} />
      <Handle type="source" position={Position.Bottom} />

      {/* Header */}
      <div style={{ padding: '8px 12px 6px', borderBottom: `1px solid ${isDark ? '#1e293b' : '#e2e8f0'}` }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: NODE_COLORS.lb, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
          ⬡ Load Balancer
        </div>
        <div style={{ fontWeight: 700, fontSize: 12, color: NODE_COLORS.lb, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {data.name as string}
        </div>
      </div>

      {/* Fields */}
      <div style={{ padding: '6px 12px 8px', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Field label="IP" value={(data.ip_address as string) ?? '—'} muted={muted} text={text} />
        <Field label="Type" value={data.type as string} muted={muted} text={text} />
        {(data.region as string | undefined) && <Field label="Region" value={data.region as string} muted={muted} text={text} />}
        <Field label="Services" value={String((data.backend_services as unknown[] | undefined)?.length ?? 0)} muted={muted} text={text} />
      </div>
    </div>
  );
}

function Field({ label, value, muted, text }: { label: string; value: string; muted: string; text: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
      <span style={{ color: muted, fontSize: 10, flexShrink: 0 }}>{label}</span>
      <span style={{ color: text, fontSize: 10, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  );
}
