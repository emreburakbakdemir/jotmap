import { useState } from 'react';
import { NODE_COLORS, STATUS_COLORS, INITX_NODE_COLORS, THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';
import { normalizeSearch } from '../utils/searchMatch';
import { Highlight } from './Highlight';
import type {
  EmbeddedLoadBalancer,
  EmbeddedBackendService,
  EmbeddedInstanceGroup,
  Instance,
  HealthCheck,
  Firewall,
} from '../types/topology';
import type {
  InitxRule,
  Supervisor,
  PkgxConfig,
  Mod,
} from '../types/initx';

export type ResourceType =
  | 'firewall' | 'lb' | 'backendService' | 'instanceGroup' | 'instance' | 'healthCheck'
  | 'initxRule' | 'initxSupervisor' | 'pkgxConfig' | 'initxInclude' | 'initxMod';

export type ResourceData =
  | Firewall
  | EmbeddedLoadBalancer
  | EmbeddedBackendService
  | EmbeddedInstanceGroup
  | Instance
  | HealthCheck
  | InitxRule
  | Supervisor
  | PkgxConfig
  | Mod;

export interface SelectedResource {
  type: ResourceType;
  data: ResourceData;
  breadcrumb?: string[];
}

interface Field {
  label: string;
  value: string | number | null | undefined;
}

const TYPE_META: Record<ResourceType, { label: string }> = {
  firewall:        { label: 'Firewall' },
  lb:              { label: 'Load Balancer' },
  backendService:  { label: 'Backend Service' },
  instanceGroup:   { label: 'Instance Group' },
  instance:        { label: 'Instance' },
  healthCheck:     { label: 'Health Check' },
  initxRule:       { label: 'Initx Rule' },
  initxSupervisor: { label: 'Supervisor' },
  pkgxConfig:      { label: 'Pkgx Config' },
  initxInclude:    { label: 'Include' },
  initxMod:        { label: 'Mod' },
};

function getFields(type: ResourceType, data: ResourceData): Field[] {
  const d = data as unknown as Record<string, unknown>;
  switch (type) {
    case 'firewall':
      return [
        { label: 'ID',        value: d.id as number },
        { label: 'Network',   value: d.network as string },
        { label: 'Direction', value: d.direction as string },
        { label: 'Priority',  value: d.priority as number },
        { label: 'Disabled',  value: d.disabled ? 'yes' : 'no' },
        { label: 'Allowed',   value: (d.allowed as unknown[] | undefined)?.length ?? 0 },
        { label: 'Denied',    value: (d.denied as unknown[] | undefined)?.length ?? 0 },
        { label: 'Target Tags',   value: (d.target_tags as string[] | undefined)?.join(', ') || '(all instances)' },
        { label: 'Source Ranges', value: (d.source_ranges as string[] | undefined)?.join(', ') || null },
        { label: 'Source Tags',   value: (d.source_tags as string[] | undefined)?.join(', ') || null },
      ];
    case 'lb':
      return [
        { label: 'ID',               value: d.id as number },
        { label: 'IP Address',       value: d.ip_address as string },
        { label: 'Type',             value: d.type as string },
        { label: 'Region',           value: d.region as string },
        { label: 'Backend Services', value: (d.backend_services as unknown[])?.length },
      ];
    case 'backendService':
      return [
        { label: 'ID',       value: d.id as number },
        { label: 'Protocol', value: d.protocol as string },
        { label: 'Type',     value: d.type as string },
        { label: 'Region',   value: d.region as string },
        { label: 'Backends',      value: (d.backends as unknown[])?.length },
        { label: 'Health Checks', value: (d.health_checks as unknown[])?.length },
      ];
    case 'instanceGroup':
      return [
        { label: 'ID',        value: d.id as number },
        { label: 'Zone',      value: d.zone as string },
        { label: 'Type',      value: d.type as string },
        { label: 'Size',      value: (d.size ?? d.target_size) as number },
        { label: 'Instances', value: (d.instances as unknown[])?.length },
      ];
    case 'instance': {
      const fields: Field[] = [
        { label: 'ID',           value: d.id as number },
        { label: 'Zone',         value: d.zone as string },
        { label: 'Machine Type', value: d.machine_type as string },
        { label: 'Status',       value: d.status as string },
      ];
      const initx = d.initx as { registry?: string } | undefined;
      if (initx?.registry) fields.push({ label: 'Registry', value: initx.registry });
      const fws = d.firewalls as unknown[] | undefined;
      if (fws?.length) fields.push({ label: 'Firewalls', value: fws.length });
      const tags = d.tags as string[] | undefined;
      if (tags?.length) fields.push({ label: 'Tags', value: tags.join(', ') });
      return fields;
    }
    case 'healthCheck':
      return [
        { label: 'ID',                  value: d.id as number },
        { label: 'Type',                value: d.type as string },
        { label: 'Region',              value: d.region as string },
        { label: 'Protocol',            value: d.protocol as string },
        { label: 'Port',                value: d.port as number },
        { label: 'Request Path',        value: d.request_path as string },
        { label: 'Check Interval',      value: d.check_interval_sec != null ? `${d.check_interval_sec}s` : null },
        { label: 'Timeout',             value: d.timeout_sec != null ? `${d.timeout_sec}s` : null },
        { label: 'Healthy Threshold',   value: d.healthy_threshold as number },
        { label: 'Unhealthy Threshold', value: d.unhealthy_threshold as number },
      ];
    case 'initxRule':
      return [
        { label: 'Pattern',     value: d.pattern as string },
        { label: 'Continue',    value: d.continue ? 'yes' : 'no' },
        { label: 'Run Scripts', value: (d.run as unknown[] | null)?.length ?? 0 },
        { label: 'Registry',    value: d.registry as string },
      ];
    case 'initxSupervisor':
      return [
        { label: 'Name',         value: d.name as string },
        { label: 'Remove',       value: d.remove ? 'yes' : 'no' },
        { label: 'Host Pattern', value: d.hostPattern as string },
      ];
    case 'pkgxConfig':
      return [
        { label: 'Name',        value: d.name as string },
        { label: 'Includes',    value: (d.use as unknown[] | undefined)?.length ?? 0 },
        { label: 'Apt Install', value: ((d.apt as { install?: string[] } | undefined)?.install?.length ?? 0) },
        { label: 'Apt Purge',   value: ((d.apt as { purge?: string[] } | undefined)?.purge?.length ?? 0) },
        { label: 'Mods',        value: (d.mods as unknown[] | undefined)?.length ?? 0 },
        { label: 'Users',       value: (d.users as unknown[] | undefined)?.length ?? 0 },
        { label: 'Paths',       value: (d.paths as unknown[] | undefined)?.length ?? 0 },
      ];
    case 'initxInclude':
      return [
        { label: 'Name',        value: d.name as string },
        { label: 'Source',       value: d.source as string },
        { label: 'Apt Install', value: ((d.apt as { install?: string[] } | undefined)?.install?.length ?? 0) },
      ];
    case 'initxMod':
      return [
        { label: 'Name',    value: d.name as string },
        { label: 'Version', value: d.version as string },
      ];
    default:
      return [];
  }
}

function getHeaderColor(type: ResourceType, data: ResourceData): string {
  if (type === 'instance') {
    const status = (data as unknown as Record<string, unknown>).status as string;
    return STATUS_COLORS[status as keyof typeof STATUS_COLORS] ?? '#94a3b8';
  }
  if (type in INITX_NODE_COLORS) {
    return INITX_NODE_COLORS[type as keyof typeof INITX_NODE_COLORS];
  }
  return NODE_COLORS[type as keyof typeof NODE_COLORS] ?? '#94a3b8';
}

/**
 * A list item is either a plain string, or an expandable entry showing only
 * its `label` until opened, then its `details` as label/value rows.
 */
interface ListItem {
  label: string;
  details: Field[];
}

interface ListSection {
  label: string;
  items: (string | ListItem)[];
}

function isExpandable(item: string | ListItem): item is ListItem {
  return typeof item !== 'string';
}

/** The detail rows shown when a firewall rule row is expanded. */
function firewallDetails(fw: Firewall): Field[] {
  const rules = [
    ...(fw.allowed ?? []).map(a => a.ports?.length ? `${a.protocol}:${a.ports.join(',')}` : a.protocol),
    ...(fw.denied ?? []).map(a => a.ports?.length ? `${a.protocol}:${a.ports.join(',')}` : a.protocol),
  ];
  return [
    { label: 'Direction', value: fw.direction },
    { label: 'Priority',  value: fw.priority },
    { label: 'Network',   value: fw.network },
    { label: fw.denied?.length ? 'Denied' : 'Allowed', value: rules.join(', ') || null },
    { label: 'Target Tags',   value: fw.target_tags?.join(', ') || '(all instances)' },
    { label: 'Source Ranges', value: fw.source_ranges?.join(', ') || null },
    { label: 'Source Tags',   value: fw.source_tags?.join(', ') || null },
    { label: 'Dest Ranges',   value: fw.dest_ranges?.join(', ') || null },
    { label: 'Disabled',      value: fw.disabled ? 'yes' : 'no' },
  ].filter(f => f.value != null);
}

function getListSections(type: ResourceType, data: ResourceData): ListSection[] {
  const d = data as unknown as Record<string, unknown>;
  const sections: ListSection[] = [];
  switch (type) {
    case 'firewall': {
      const allowed = d.allowed as { protocol: string; ports?: string[] }[] | undefined;
      const denied  = d.denied  as { protocol: string; ports?: string[] }[] | undefined;
      if (allowed?.length) sections.push({ label: 'Allowed', items: allowed.map(a => a.ports?.length ? `${a.protocol}:${a.ports.join(',')}` : a.protocol) });
      if (denied?.length)  sections.push({ label: 'Denied',  items: denied.map(a => a.ports?.length ? `${a.protocol}:${a.ports.join(',')}` : a.protocol) });
      break;
    }
    case 'initxRule': {
      const run = d.run as string[] | null;
      if (run?.length) sections.push({ label: 'Run Scripts', items: run });
      break;
    }
    case 'pkgxConfig': {
      const apt = d.apt as { install?: string[]; purge?: string[] } | undefined;
      const use = d.use as { name: string }[] | undefined;
      const paths = d.paths as { path: string; uid?: number; gid?: number }[] | undefined;
      const users = d.users as { name: string; uid?: number; gid?: number }[] | undefined;
      const mods = d.mods as { name: string; version: string }[] | undefined;
      if (use?.length) sections.push({ label: 'Includes', items: use.map(i => i.name) });
      if (apt?.install?.length) sections.push({ label: 'Apt Install', items: apt.install });
      if (apt?.purge?.length) sections.push({ label: 'Apt Purge', items: apt.purge });
      if (mods?.length) sections.push({ label: 'Mods', items: mods.map(m => `${m.name} ${m.version}`) });
      if (paths?.length) sections.push({ label: 'Paths', items: paths.map(p => `${p.path} (${p.uid}:${p.gid})`) });
      if (users?.length) sections.push({ label: 'Users', items: users.map(u => `${u.name} (${u.uid}:${u.gid})`) });
      break;
    }
    case 'initxInclude': {
      const apt = d.apt as { install?: string[]; purge?: string[] } | undefined;
      if (apt?.install?.length) sections.push({ label: 'Apt Install', items: apt.install });
      if (apt?.purge?.length) sections.push({ label: 'Apt Purge', items: apt.purge });
      break;
    }
    case 'instance': {
      const initx = d.initx as { run?: string[]; supervisor?: { name: string; remove: boolean }[] } | undefined;
      if (initx?.supervisor?.length) {
        sections.push({
          label: 'Supervisor',
          items: initx.supervisor.map(s => s.remove ? `rm:${s.name}` : s.name),
        });
      }
      if (initx?.run?.length) {
        sections.push({ label: 'Run Scripts', items: initx.run });
      }
      const fws = d.firewalls as Firewall[] | undefined;
      if (fws?.length) {
        // Collapsed these show just the rule name; the rest of the rule is
        // behind the row's disclosure toggle.
        sections.push({
          label: 'Firewall Rules',
          items: fws.map(fw => ({ label: fw.name, details: firewallDetails(fw) })),
        });
      }
      break;
    }
    default:
      break;
  }
  return sections;
}

/**
 * A list row that shows only its label until expanded, then reveals the
 * item's detail rows beneath it.
 */
function ExpandableItem({ item, needle, striped, t }: {
  item: ListItem;
  needle: string;
  striped: boolean;
  t: typeof THEME.light | typeof THEME.dark;
}) {
  // Open when the search matched something only visible once expanded, so a
  // hit is never hidden behind a collapsed row.
  const matchesDetails = needle !== ''
    && !item.label.toLowerCase().includes(needle)
    && item.details.some(f => f.value != null && String(f.value).toLowerCase().includes(needle));
  const [open, setOpen] = useState(false);
  const expanded = open || matchesDetails;

  return (
    <div style={{ background: striped ? t.surface : 'transparent' }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 6,
          padding: '4px 16px 4px 16px',
          fontSize: 11,
          color: t.textSecond,
          cursor: 'pointer',
          userSelect: 'none',
          wordBreak: 'break-all',
        }}
      >
        <span style={{ color: t.textMuted, fontSize: 8, flexShrink: 0, width: 8 }}>
          {expanded ? '▼' : '▶'}
        </span>
        <span style={{ flex: 1 }}>
          <Highlight text={item.label} needle={needle} />
        </span>
      </div>
      {expanded && (
        <div style={{ paddingBottom: 4 }}>
          {item.details.map(field => (
            <div key={field.label} style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 12,
              padding: '3px 16px 3px 30px',
              fontSize: 11,
            }}>
              <span style={{ color: t.textMuted, flexShrink: 0 }}>{field.label}</span>
              <span style={{ color: t.textSecond, textAlign: 'right', wordBreak: 'break-all' }}>
                {field.value != null && field.value !== ''
                  ? <Highlight text={String(field.value)} needle={needle} />
                  : '—'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface Props {
  selected: SelectedResource;
  search?: string;
  onClose: () => void;
}

export function DetailPanel({ selected, search = '', onClose }: Props) {
  const { isDark }  = useTheme();
  const t           = isDark ? THEME.dark : THEME.light;
  const needle      = normalizeSearch(search);
  const { type, data, breadcrumb } = selected;
  const meta        = TYPE_META[type];
  const fields      = getFields(type, data);
  const headerColor = getHeaderColor(type, data);
  const d           = data as unknown as Record<string, unknown>;
  const name        = (d.name as string) ?? (d.pattern as string);
  const listSections = getListSections(type, data);

  return (
    <div style={{
      width: 320,
      height: '100vh',
      background: t.bg,
      borderLeft: `1px solid ${t.border}`,
      display: 'flex',
      flexDirection: 'column',
      fontFamily: 'monospace',
      flexShrink: 0,
      overflowY: 'auto',
    }}>
      {/* Header */}
      <div style={{
        borderTop: `4px solid ${headerColor}`,
        padding: '16px',
        position: 'relative',
        borderBottom: `1px solid ${t.border}`,
      }}>
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            background: 'none',
            border: 'none',
            fontSize: 18,
            cursor: 'pointer',
            color: t.textMuted,
            lineHeight: 1,
            padding: '2px 6px',
          }}
        >
          ×
        </button>
        {breadcrumb && breadcrumb.length > 0 && (
          <div style={{
            fontSize: 10,
            color: t.textMuted,
            fontFamily: 'monospace',
            marginBottom: 6,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 2,
            alignItems: 'center',
          }}>
            {breadcrumb.map((crumb, i) => (
              <span key={i}>
                {i > 0 && <span style={{ margin: '0 3px', opacity: 0.5 }}>›</span>}
                <span><Highlight text={crumb} needle={needle} /></span>
              </span>
            ))}
          </div>
        )}
        <div style={{ fontSize: 15, fontWeight: 700, color: t.textPrimary, marginBottom: 4, paddingRight: 24 }}>
          <Highlight text={name} needle={needle} />
        </div>
        <div style={{ fontSize: 11, color: headerColor, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {meta.label}
        </div>
      </div>

      {/* Fields */}
      <div>
        {fields.map((field, i) => (
          <div key={field.label} style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            padding: '8px 16px',
            background: i % 2 === 0 ? t.surface : 'transparent',
            gap: 12,
          }}>
            <span style={{ fontSize: 12, color: t.textMuted, flexShrink: 0 }}>
              {field.label}
            </span>
            <span style={{
              fontSize: 12,
              color: field.label === 'Status'
                ? STATUS_COLORS[(field.value as string) as keyof typeof STATUS_COLORS] ?? t.textSecond
                : field.label === 'Remove' && field.value === 'yes'
                ? '#ef4444'
                : t.textSecond,
              fontWeight: field.label === 'Status' || field.label === 'Remove' ? 600 : 400,
              textAlign: 'right',
              wordBreak: 'break-all',
            }}>
              {field.value != null && field.value !== ''
                ? <Highlight text={String(field.value)} needle={needle} />
                : '—'}
            </span>
          </div>
        ))}
      </div>

      {/* List sections (apt packages, paths, users, scripts, etc.) */}
      {listSections.map(section => (
        <div key={section.label} style={{ borderTop: `1px solid ${t.border}` }}>
          <div style={{
            padding: '8px 16px',
            fontSize: 11,
            fontWeight: 600,
            color: t.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            background: t.surface,
          }}>
            {section.label} ({section.items.length})
          </div>
          {section.items.map((item, i) => isExpandable(item) ? (
            <ExpandableItem
              key={i}
              item={item}
              needle={needle}
              striped={i % 2 !== 0}
              t={t}
            />
          ) : (
            <div key={i} style={{
              padding: '4px 16px 4px 24px',
              fontSize: 11,
              color: t.textSecond,
              background: i % 2 === 0 ? 'transparent' : t.surface,
              wordBreak: 'break-all',
            }}>
              <Highlight text={item} needle={needle} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
