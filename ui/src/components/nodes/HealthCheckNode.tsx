import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { NODE_COLORS, NODE_BG, NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

function Field({ label, value, muted, text }: { label: string; value: string; muted: string; text: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
      <span style={{ color: muted, fontSize: 10, flexShrink: 0 }}>{label}</span>
      <span style={{ color: text, fontSize: 10, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  );
}

export function HealthCheckNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;
  const muted  = isDark ? '#64748b' : '#94a3b8';
  const text   = isDark ? '#cbd5e1' : '#334155';

  const protocol    = data.protocol as string | null;
  const port        = data.port as number | null;
  const requestPath = data.request_path as string | null;
  const interval    = data.check_interval_sec as number | null;
  const timeout     = data.timeout_sec as number | null;

  return (
    <div style={{
      background: isDark ? NODE_BG_DARK.healthCheck : NODE_BG.healthCheck,
      borderTop: `4px solid ${NODE_COLORS.healthCheck}`,
      borderRadius: 6,
      width: 220,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 2px 8px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.10)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: text,
      overflow: 'hidden',
    }}>
      <Handle type="target" position={Position.Top} />

      <div style={{ padding: '8px 12px 6px', borderBottom: `1px solid ${isDark ? '#1e293b' : '#e2e8f0'}` }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: NODE_COLORS.healthCheck, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
          ♥ Health Check
        </div>
        <div style={{ fontWeight: 700, fontSize: 12, color: NODE_COLORS.healthCheck, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {data.name as string}
        </div>
      </div>

      <div style={{ padding: '6px 12px 8px', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Field label="Protocol" value={protocol ?? '—'}                              muted={muted} text={text} />
        <Field label="Port"     value={port != null ? String(port) : '—'}            muted={muted} text={text} />
        {requestPath && <Field label="Path"     value={requestPath}                  muted={muted} text={text} />}
        {interval != null && <Field label="Interval" value={`${interval}s`}          muted={muted} text={text} />}
        {timeout  != null && <Field label="Timeout"  value={`${timeout}s`}           muted={muted} text={text} />}
        {(data.region as string | undefined) && <Field label="Region" value={data.region as string} muted={muted} text={text} />}
      </div>
    </div>
  );
}
