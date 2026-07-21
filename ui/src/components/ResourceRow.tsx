import { NODE_COLORS, STATUS_COLORS, THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';
import type { ResourceType, ResourceData } from './DetailPanel';

const RESOURCE_TYPE_LABEL: Record<ResourceType, string> = {
  firewall:        'firewall',
  lb:              'load-balancer',
  backendService:  'backend-service',
  instanceGroup:   'instance-group',
  instance:        'instance',
  healthCheck:     'health-check',
  initxRule:       'initx-rule',
  initxSupervisor: 'supervisor',
  pkgxConfig:      'pkgx-config',
  initxInclude:    'include',
  initxMod:        'mod',
};

function getSummaryChips(type: ResourceType, data: unknown): string[] {
  const d = data as Record<string, unknown>;
  switch (type) {
    case 'firewall':
      return [
        d.direction as string,
        `p:${d.priority}`,
        (d.target_tags as string[] | undefined)?.join(',') || 'all',
        RESOURCE_TYPE_LABEL.firewall,
      ].filter(Boolean);
    case 'lb':
      return [d.ip_address as string, d.type as string, d.region as string, RESOURCE_TYPE_LABEL.lb].filter(Boolean);
    case 'backendService':
      return [d.protocol as string, d.type as string, d.region as string, RESOURCE_TYPE_LABEL.backendService].filter(Boolean);
    case 'instanceGroup':
      return [d.zone as string, d.type as string, `size: ${d.size ?? d.target_size ?? '?'}`, RESOURCE_TYPE_LABEL.instanceGroup].filter(Boolean);
    case 'instance': {
      const chips = [d.zone as string, d.machine_type as string].filter(Boolean);
      const initx = d.initx as { registry?: string } | undefined;
      if (initx?.registry) chips.push(initx.registry);
      chips.push(RESOURCE_TYPE_LABEL.instance);
      return chips;
    }
    case 'healthCheck':
      return [
        d.protocol ? `${d.protocol}:${d.port}` : null,
        d.region as string,
        RESOURCE_TYPE_LABEL.healthCheck,
      ].filter(Boolean) as string[];
    default:
      return [];
  }
}

function getAccentColor(type: ResourceType, data: unknown): string {
  if (type === 'instance') {
    const status = (data as Record<string, unknown>).status as string;
    return STATUS_COLORS[status as keyof typeof STATUS_COLORS] ?? '#94a3b8';
  }
  return NODE_COLORS[type as keyof typeof NODE_COLORS] ?? '#94a3b8';
}

const TYPE_ICONS: Record<ResourceType, string> = {
  firewall:        '■',
  lb:              '⬡',
  backendService:  '◆',
  instanceGroup:   '▣',
  instance:        '●',
  healthCheck:     '♥',
  initxRule:       '◈',
  initxSupervisor: '▸',
  pkgxConfig:      '◇',
  initxInclude:    '↗',
  initxMod:        '⬡',
};

interface Props {
  type: ResourceType;
  data: ResourceData;
  indent?: number;
  selected?: boolean;
  collapsedSummary?: string;
  onSelect: () => void;
}

export function ResourceRow({ type, data, indent = 0, selected = false, collapsedSummary, onSelect }: Props) {
  const { isDark }  = useTheme();
  const t           = isDark ? THEME.dark : THEME.light;
  const accent      = getAccentColor(type, data);
  const chips       = getSummaryChips(type, data);
  const name        = (data as unknown as Record<string, unknown>).name as string;
  const basePadding = 16 + indent * 20;

  return (
    <div
      onClick={onSelect}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: `7px 16px 7px ${basePadding}px`,
        cursor: 'pointer',
        userSelect: 'none',
        borderLeft: `3px solid ${selected ? accent : 'transparent'}`,
        background: selected ? `${accent}10` : 'transparent',
        transition: 'background 0.15s, border-color 0.15s',
      }}
    >
      <span style={{ color: accent, fontSize: 11, width: 12, flexShrink: 0 }}>
        {TYPE_ICONS[type]}
      </span>
      <span style={{
        fontFamily: 'monospace',
        fontSize: 12,
        fontWeight: 600,
        color: t.textSecond,
        minWidth: 0,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        flex: '0 0 auto',
        maxWidth: 260,
      }}>
        {name}
      </span>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', flex: 1 }}>
        {chips.map((chip, i) => {
          const isTypeChip = i === chips.length - 1;
          return (
            <span key={chip} style={{
              fontSize: 10,
              fontFamily: 'monospace',
              color: isTypeChip ? accent : (isDark ? '#cbd5e1' : '#334155'),
              background: isTypeChip ? `${accent}18` : (isDark ? '#334155' : '#e2e8f0'),
              border: isTypeChip ? `1px solid ${accent}40` : `1px solid ${isDark ? '#475569' : '#cbd5e1'}`,
              padding: '1px 6px',
              borderRadius: 3,
              fontWeight: isTypeChip ? 600 : 400,
            }}>
              {chip}
            </span>
          );
        })}
      </div>
      {collapsedSummary && (
        <span style={{
          fontSize: 10,
          fontFamily: 'monospace',
          color: t.textMuted,
          background: t.surface,
          border: `1px solid ${t.border}`,
          padding: '1px 7px',
          borderRadius: 3,
          flexShrink: 0,
          whiteSpace: 'nowrap',
        }}>
          {collapsedSummary}
        </span>
      )}
    </div>
  );
}
