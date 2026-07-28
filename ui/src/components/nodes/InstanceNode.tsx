import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { NODE_BG, NODE_BG_DARK, STATUS_COLORS } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

function Field({ label, value, muted, text, valueColor }: { label: string; value: string; muted: string; text: string; valueColor?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
      <span style={{ color: muted, fontSize: 10, flexShrink: 0 }}>{label}</span>
      <span style={{ color: valueColor ?? text, fontSize: 10, fontWeight: valueColor ? 600 : 400, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  );
}

export function InstanceNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed      = data.dimmed as boolean | undefined;
  const muted       = isDark ? '#64748b' : '#94a3b8';
  const text        = isDark ? '#cbd5e1' : '#334155';
  const status      = data.status as string;
  const statusColor = STATUS_COLORS[status as keyof typeof STATUS_COLORS] ?? '#64748b';
  const initx        = data.initx as { registry?: string; run?: string[]; supervisor?: unknown[] } | undefined;
  const firewallCount = (data.firewalls as unknown[] | undefined)?.length ?? 0;
  const unconnected  = data.unconnected as boolean | undefined;

  return (
    <div style={{
      background: isDark ? NODE_BG_DARK.instance : NODE_BG.instance,
      borderTop: `4px solid ${statusColor}`,
      borderLeft: unconnected ? `1px dashed ${muted}` : undefined,
      borderRight: unconnected ? `1px dashed ${muted}` : undefined,
      borderBottom: unconnected ? `1px dashed ${muted}` : undefined,
      borderRadius: 6,
      width: 210,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 2px 8px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.10)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: text,
      overflow: 'hidden',
    }}>
      {!unconnected && <Handle type="target" position={Position.Top} />}

      <div style={{ padding: '8px 12px 6px', borderBottom: `1px solid ${isDark ? '#1e293b' : '#e2e8f0'}` }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: statusColor, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
          Instance
        </div>
        <div style={{ fontWeight: 700, fontSize: 12, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {data.name as string}
        </div>
      </div>

      <div style={{ padding: '6px 12px 8px', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Field label="Status"  value={status}                             muted={muted} text={text} valueColor={statusColor} />
        <Field label="Zone"    value={data.zone as string}                muted={muted} text={text} />
        {(data.machine_type as string | undefined) && (
          <Field label="Machine" value={data.machine_type as string}      muted={muted} text={text} />
        )}
        {initx?.registry && (
          <Field label="Registry" value={initx.registry}                  muted={muted} text={text} />
        )}
        {(initx?.supervisor?.length ?? 0) > 0 && (
          <Field label="Supervisors" value={String(initx!.supervisor!.length)} muted={muted} text={text} />
        )}
        {(initx?.run?.length ?? 0) > 0 && (
          <Field label="Run scripts" value={String(initx!.run!.length)}   muted={muted} text={text} />
        )}
        {firewallCount > 0 && (
          <Field label="Firewalls" value={String(firewallCount)} muted={muted} text={text} />
        )}
      </div>
    </div>
  );
}
