import { useState, useMemo } from 'react';
import type {
  Topology, EmbeddedLoadBalancer, EmbeddedBackendService, EmbeddedInstanceGroup,
} from '../types/topology';
import { deepMatches, deepMatchesExcept, normalizeSearch } from '../utils/searchMatch';
import type { VisibleTypes } from './Sidebar';
import { type VisibleStatuses, isStatusVisible } from '../utils/instanceStatus';
import { countByType, isTypeVisible } from '../utils/resourceTypes';
import type { SelectedResource, ResourceType } from './DetailPanel';
import { ResourceRow } from './ResourceRow';
import { NODE_COLORS, THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';

interface Props {
  topology: Topology;
  search: string;
  visibleTypes: VisibleTypes;
  visibleStatuses: VisibleStatuses;
  selected: SelectedResource | null;
  onSelect: (resource: SelectedResource | null) => void;
}

// Search runs over the whole resource, not just its name: a firewall rule
// name, a network tag, an initx supervisor or an open port all surface the
// resources carrying them. Single-character input is ignored as too broad.
function needleOf(search: string): string {
  const needle = normalizeSearch(search);
  return needle.length <= 1 ? '' : needle;
}

function matches(resource: unknown, search: string): boolean {
  return deepMatches(resource, needleOf(search));
}

function igMatchesSearch(ig: EmbeddedInstanceGroup, needle: string): boolean {
  return deepMatchesExcept(ig, needle, ['instances'])
    || ig.instances.some(vm => deepMatches(vm, needle));
}

function bsMatchesSearch(bs: EmbeddedBackendService, needle: string): boolean {
  return deepMatchesExcept(bs, needle, ['backends', 'health_checks'])
    || bs.health_checks.some(hc => deepMatches(hc, needle))
    || bs.backends.some(({ group: ig }) => igMatchesSearch(ig, needle));
}

function lbMatchesSearch(lb: EmbeddedLoadBalancer, search: string): boolean {
  const needle = needleOf(search);
  if (!needle) return true;
  return deepMatchesExcept(lb, needle, ['backend_services'])
    || lb.backend_services.some(bs => bsMatchesSearch(bs, needle));
}

function isSelected(selected: SelectedResource | null, type: string, id: string | number): boolean {
  if (!selected) return false;
  return selected.type === type && (selected.data as unknown as { id: string | number }).id === id;
}

function SectionHeader({
  label, color, count, total, collapsed,
  onToggle, t,
}: {
  label: string; color: string;
  count: number; total: number; collapsed: boolean;
  onToggle: () => void;
  t: typeof THEME.light | typeof THEME.dark;
}) {
  return (
    <div
      onClick={onToggle}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '10px 16px', cursor: 'pointer',
        background: t.bg, borderBottom: `1px solid ${t.border}`,
        position: 'sticky', top: 0, zIndex: 2, userSelect: 'none',
      }}
    >
      <span style={{ fontWeight: 700, fontSize: 12, color: t.textPrimary, flex: 1 }}>{label}</span>
      <span style={{
        fontSize: 11, color, background: `${color}15`,
        padding: '1px 8px', borderRadius: 10, fontWeight: 600,
      }}>
        {count !== total ? `${count} / ${total}` : total}
      </span>
      <span style={{ color: t.textMuted, fontSize: 10, marginLeft: 4 }}>
        {collapsed ? '▶' : '▼'}
      </span>
    </div>
  );
}

function toggleBtnStyle(color: string, borderColor: string): React.CSSProperties {
  return {
    background: 'none', border: 'none',
    borderRight: `1px solid ${borderColor}`,
    padding: '0 8px', cursor: 'pointer',
    color, fontSize: 9, flexShrink: 0,
  };
}

export function ResourceBrowser({ topology, search, visibleTypes, visibleStatuses, selected, onSelect }: Props) {
  const { isDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;
  const needle = needleOf(search);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  function toggleSection(key: string) {
    setCollapsed(prev => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleChildren(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    setOpenIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function openChildren(id: string) {
    setOpenIds(prev => new Set([...prev, id]));
  }

  const isOpen = (id: string) => openIds.has(id);

  function sel(type: ResourceType, data: SelectedResource['data'], id: string, breadcrumb?: string[]) {
    return () => {
      openChildren(id);
      onSelect(isSelected(selected, type, (data as unknown as { id: number }).id) ? null : { type, data, breadcrumb });
    };
  }

  // --- filtered data ---
  const visibleLbs = useMemo(
    () => topology.load_balancers.filter(lb => lbMatchesSearch(lb, search)),
    [topology, search]
  );
  const visibleBs  = useMemo(() => topology.backend_services.filter(r => matches(r, search)), [topology, search]);
  const visibleIg  = useMemo(() => topology.instance_groups.filter(r => matches(r, search)), [topology, search]);
  const visibleVms = useMemo(() => topology.instances.filter(r =>
    matches(r, search) && isStatusVisible(r.status, visibleStatuses)
  ), [topology, search, visibleStatuses]);
  const visibleHcs = useMemo(() => topology.health_checks.filter(r => matches(r, search)), [topology, search]);
  const visibleFws = useMemo(() => (topology.firewalls ?? []).filter(r => matches(r, search)), [topology, search]);

  // Auto-expand matching paths in nested tree
  useMemo(() => {
    if (!needle) return;
    const toOpen = new Set<string>();
    for (const lb of visibleLbs) {
      toOpen.add(`lb-${lb.name}`);
      for (const bs of lb.backend_services) {
        const bsId = `bs-${lb.name}-${bs.name}`;
        if (bsMatchesSearch(bs, needle)) toOpen.add(bsId);
        for (const { group: ig } of bs.backends) {
          const igId = `ig-${lb.name}-${bs.name}-${ig.name}`;
          if (igMatchesSearch(ig, needle)) {
            toOpen.add(bsId); toOpen.add(igId);
          }
        }
      }
    }
    setOpenIds(prev => new Set([...prev, ...toOpen]));
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const noMatch = <div style={{ padding: '12px 16px', fontSize: 11, color: t.textMuted }}>No matches</div>;

  // A type the project has none of is hidden outright rather than rendered as
  // an empty "No matches" section — the sidebar draws it blank and dimmed, so
  // leaving its section here made an unticked type look like it was still on.
  const typeCounts = countByType(topology);
  const show = (key: keyof VisibleTypes) => isTypeVisible(key, visibleTypes, typeCounts);

  return (
    <div style={{ flex: 1, height: '100%', overflowY: 'auto', background: t.surface, fontFamily: 'monospace' }}>

      {/* ── 0. FIREWALLS (flat) ── */}
      {show('firewall') && <>
        <SectionHeader
          label="Firewalls" color={NODE_COLORS.firewall}
          count={visibleFws.length} total={(topology.firewalls ?? []).length}
          collapsed={!!collapsed['fw']} onToggle={() => toggleSection('fw')} t={t}
        />
        {!collapsed['fw'] && (
          <div>
            {visibleFws.length === 0 ? noMatch
              : visibleFws.map(fw => (
                <ResourceRow needle={needle} key={fw.id} type="firewall" data={fw as unknown as import('./DetailPanel').ResourceData}
                  selected={isSelected(selected, 'firewall', fw.id)}
                  onSelect={() => onSelect(isSelected(selected, 'firewall', fw.id) ? null : { type: 'firewall', data: fw as unknown as import('./DetailPanel').ResourceData })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 1. LOAD BALANCERS (nested tree) ── */}
      {show('lb') && <>
        <SectionHeader
          label="Load Balancers" color={NODE_COLORS.lb}
          count={visibleLbs.length} total={topology.load_balancers.length}
          collapsed={!!collapsed['lb']} onToggle={() => toggleSection('lb')} t={t}
        />
        {!collapsed['lb'] && (
          <div>
            {visibleLbs.length === 0 ? noMatch
              : visibleLbs.map(lb => {
                const lbId = `lb-${lb.name}`;
                const lbOpen = isOpen(lbId);
                const lbInstanceCount = lb.backend_services.reduce(
                  (sum, bs) => sum + bs.backends.reduce((s, { group: ig }) => s + ig.instances.length, 0), 0
                );
                const lbCollapsedSummary = !lbOpen
                  ? `${lb.backend_services.length} service${lb.backend_services.length !== 1 ? 's' : ''} · ${lbInstanceCount} instance${lbInstanceCount !== 1 ? 's' : ''}`
                  : undefined;
                return (
                  <div key={lb.id} style={{ borderBottom: `1px solid ${t.border}` }}>
                    <div style={{ display: 'flex', alignItems: 'stretch' }}>
                      <button onClick={e => toggleChildren(lbId, e)} style={toggleBtnStyle(lbOpen ? NODE_COLORS.lb : t.textMuted, t.border)}>
                        {lbOpen ? '▼' : '▶'}
                      </button>
                      <div style={{ flex: 1 }}>
                        <ResourceRow needle={needle} type="lb" data={lb} indent={0}
                          selected={isSelected(selected, 'lb', lb.id)}
                          collapsedSummary={lbCollapsedSummary}
                          onSelect={sel('lb', lb, lbId)} />
                      </div>
                    </div>

                    {lbOpen && (
                      <div style={{ borderLeft: `2px solid ${NODE_COLORS.lb}20`, marginLeft: 24 }}>
                        {lb.backend_services.map(bs => {
                          const bsId = `bs-${lb.name}-${bs.name}`;
                          const bsOpen = isOpen(bsId);
                          const bsInstanceCount = bs.backends.reduce((s, { group: ig }) => s + ig.instances.length, 0);
                          const bsCollapsedSummary = !bsOpen
                            ? `${bs.backends.length} group${bs.backends.length !== 1 ? 's' : ''} · ${bsInstanceCount} instance${bsInstanceCount !== 1 ? 's' : ''}`
                            : undefined;
                          return (
                            <div key={bs.id}>
                              <div style={{ display: 'flex', alignItems: 'stretch' }}>
                                <button onClick={e => toggleChildren(bsId, e)} style={toggleBtnStyle(bsOpen ? NODE_COLORS.backendService : t.textMuted, t.border)}>
                                  {bsOpen ? '▼' : '▶'}
                                </button>
                                <div style={{ flex: 1 }}>
                                  <ResourceRow needle={needle} type="backendService" data={bs} indent={1}
                                    selected={isSelected(selected, 'backendService', bs.id)}
                                    collapsedSummary={bsCollapsedSummary}
                                    onSelect={sel('backendService', bs, bsId, [lb.name])} />
                                </div>
                              </div>

                              {bsOpen && (
                                <div style={{ borderLeft: `2px solid ${NODE_COLORS.backendService}20`, marginLeft: 24 }}>
                                  {bs.backends.map(({ group: ig }) => {
                                    const igId = `ig-${lb.name}-${bs.name}-${ig.name}`;
                                    const igOpen = isOpen(igId);
                                    const filteredVms = ig.instances.filter(
                                      vm => isStatusVisible(vm.status, visibleStatuses)
                                    );
                                    const igCollapsedSummary = !igOpen
                                      ? `${ig.instances.length} instance${ig.instances.length !== 1 ? 's' : ''}`
                                      : undefined;
                                    return (
                                      <div key={ig.id}>
                                        <div style={{ display: 'flex', alignItems: 'stretch' }}>
                                          <button onClick={e => toggleChildren(igId, e)} style={toggleBtnStyle(igOpen ? NODE_COLORS.instanceGroup : t.textMuted, t.border)}>
                                            {igOpen ? '▼' : '▶'}
                                          </button>
                                          <div style={{ flex: 1 }}>
                                            <ResourceRow needle={needle} type="instanceGroup" data={ig} indent={2}
                                              selected={isSelected(selected, 'instanceGroup', ig.id)}
                                              collapsedSummary={igCollapsedSummary}
                                              onSelect={sel('instanceGroup', ig, igId, [lb.name, bs.name])} />
                                          </div>
                                        </div>
                                        {igOpen && (
                                          <div style={{ borderLeft: `2px solid ${t.border}`, marginLeft: 24 }}>
                                            {filteredVms.length === 0
                                              ? <div style={{ padding: '6px 16px 6px 76px', fontSize: 11, color: t.textMuted }}>No instances match status filter</div>
                                              : filteredVms.map(vm => (
                                                <ResourceRow needle={needle} key={vm.id} type="instance" data={vm} indent={3}
                                                  selected={isSelected(selected, 'instance', vm.id)}
                                                  onSelect={() => onSelect(isSelected(selected, 'instance', vm.id) ? null : { type: 'instance', data: vm, breadcrumb: [lb.name, bs.name, ig.name] })} />
                                              ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                  {bs.health_checks.map(hc => (
                                    <ResourceRow needle={needle} key={hc.id} type="healthCheck" data={hc} indent={2}
                                      selected={isSelected(selected, 'healthCheck', hc.id)}
                                      onSelect={() => onSelect(isSelected(selected, 'healthCheck', hc.id) ? null : { type: 'healthCheck', data: hc, breadcrumb: [lb.name, bs.name] })} />
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            }
          </div>
        )}
      </>}

      {/* ── 2. BACKEND SERVICES (flat) ── */}
      {show('backendService') && <>
        <SectionHeader
          label="Backend Services" color={NODE_COLORS.backendService}
          count={visibleBs.length} total={topology.backend_services.length}
          collapsed={!!collapsed['bs']} onToggle={() => toggleSection('bs')} t={t}
        />
        {!collapsed['bs'] && (
          <div>
            {visibleBs.length === 0 ? noMatch
              : visibleBs.map(bs => (
                <ResourceRow needle={needle} key={bs.id} type="backendService" data={bs}
                  selected={isSelected(selected, 'backendService', bs.id)}
                  onSelect={() => onSelect(isSelected(selected, 'backendService', bs.id) ? null : { type: 'backendService', data: bs })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 3. INSTANCE GROUPS (flat) ── */}
      {show('instanceGroup') && <>
        <SectionHeader
          label="Instance Groups" color={NODE_COLORS.instanceGroup}
          count={visibleIg.length} total={topology.instance_groups.length}
          collapsed={!!collapsed['ig']} onToggle={() => toggleSection('ig')} t={t}
        />
        {!collapsed['ig'] && (
          <div>
            {visibleIg.length === 0 ? noMatch
              : visibleIg.map(ig => (
                <ResourceRow needle={needle} key={ig.id} type="instanceGroup" data={ig}
                  selected={isSelected(selected, 'instanceGroup', ig.id)}
                  onSelect={() => onSelect(isSelected(selected, 'instanceGroup', ig.id) ? null : { type: 'instanceGroup', data: ig })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 4. INSTANCES (flat) ── */}
      {show('instance') && <>
        <SectionHeader
          label="Instances" color="#64748b"
          count={visibleVms.length} total={topology.instances.length}
          collapsed={!!collapsed['vm']} onToggle={() => toggleSection('vm')} t={t}
        />
        {!collapsed['vm'] && (
          <div>
            {visibleVms.length === 0 ? noMatch
              : visibleVms.map(vm => (
                <ResourceRow needle={needle} key={vm.id} type="instance" data={vm}
                  selected={isSelected(selected, 'instance', vm.id)}
                  onSelect={() => onSelect(isSelected(selected, 'instance', vm.id) ? null : { type: 'instance', data: vm })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 5. HEALTH CHECKS (flat) ── */}
      {show('healthCheck') && <>
        <SectionHeader
          label="Health Checks" color={NODE_COLORS.healthCheck}
          count={visibleHcs.length} total={topology.health_checks.length}
          collapsed={!!collapsed['hc']} onToggle={() => toggleSection('hc')} t={t}
        />
        {!collapsed['hc'] && (
          <div>
            {visibleHcs.length === 0 ? noMatch
              : visibleHcs.map(hc => (
                <ResourceRow needle={needle} key={hc.id} type="healthCheck" data={hc}
                  selected={isSelected(selected, 'healthCheck', hc.id)}
                  onSelect={() => onSelect(isSelected(selected, 'healthCheck', hc.id) ? null : { type: 'healthCheck', data: hc })} />
              ))}
          </div>
        )}
      </>}

    </div>
  );
}
