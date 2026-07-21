import { useState, useMemo } from 'react';
import type { Topology, EmbeddedLoadBalancer } from '../types/topology';
import type { VisibleTypes, VisibleStatuses } from './Sidebar';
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

function matches(name: string, search: string): boolean {
  if (search.length <= 1) return true;
  return name.toLowerCase().includes(search.toLowerCase());
}

function lbMatchesSearch(lb: EmbeddedLoadBalancer, search: string): boolean {
  if (search.length <= 1) return true;
  if (matches(lb.name, search)) return true;
  for (const bs of lb.backend_services) {
    if (matches(bs.name, search)) return true;
    for (const hc of bs.health_checks) {
      if (matches(hc.name, search)) return true;
    }
    for (const { group: ig } of bs.backends) {
      if (matches(ig.name, search)) return true;
      for (const vm of ig.instances) {
        if (matches(vm.name, search)) return true;
      }
    }
  }
  return false;
}

function isSelected(selected: SelectedResource | null, type: string, id: string | number): boolean {
  if (!selected) return false;
  return selected.type === type && (selected.data as unknown as { id: string | number }).id === id;
}

function SectionHeader({
  icon, label, color, count, total, collapsed,
  onToggle, t,
}: {
  icon: string; label: string; color: string;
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
      <span style={{ color, fontSize: 13 }}>{icon}</span>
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
  const visibleBs  = useMemo(() => topology.backend_services.filter(r => matches(r.name, search)), [topology, search]);
  const visibleIg  = useMemo(() => topology.instance_groups.filter(r => matches(r.name, search)), [topology, search]);
  const visibleVms = useMemo(() => topology.instances.filter(r =>
    matches(r.name, search) && visibleStatuses[r.status as keyof VisibleStatuses] !== false
  ), [topology, search, visibleStatuses]);
  const visibleHcs = useMemo(() => topology.health_checks.filter(r => matches(r.name, search)), [topology, search]);
  const visibleFws = useMemo(() => (topology.firewalls ?? []).filter(r => matches(r.name, search)), [topology, search]);

  // Auto-expand matching paths in nested tree
  useMemo(() => {
    if (search.length <= 1) return;
    const toOpen = new Set<string>();
    for (const lb of visibleLbs) {
      toOpen.add(`lb-${lb.name}`);
      for (const bs of lb.backend_services) {
        const bsId = `bs-${lb.name}-${bs.name}`;
        if (matches(bs.name, search)) toOpen.add(bsId);
        for (const hc of bs.health_checks) {
          if (matches(hc.name, search)) toOpen.add(bsId);
        }
        for (const { group: ig } of bs.backends) {
          const igId = `ig-${lb.name}-${bs.name}-${ig.name}`;
          if (matches(ig.name, search) || ig.instances.some(vm => matches(vm.name, search))) {
            toOpen.add(bsId); toOpen.add(igId);
          }
        }
      }
    }
    setOpenIds(prev => new Set([...prev, ...toOpen]));
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const noMatch = <div style={{ padding: '12px 16px', fontSize: 11, color: t.textMuted }}>No matches</div>;

  return (
    <div style={{ flex: 1, height: '100%', overflowY: 'auto', background: t.surface, fontFamily: 'monospace' }}>

      {/* ── 0. FIREWALLS (flat) ── */}
      {visibleTypes.firewall && <>
        <SectionHeader
          icon="■" label="Firewalls" color={NODE_COLORS.firewall}
          count={visibleFws.length} total={(topology.firewalls ?? []).length}
          collapsed={!!collapsed['fw']} onToggle={() => toggleSection('fw')} t={t}
        />
        {!collapsed['fw'] && (
          <div>
            {visibleFws.length === 0 ? noMatch
              : visibleFws.map(fw => (
                <ResourceRow key={fw.id} type="firewall" data={fw as unknown as import('./DetailPanel').ResourceData}
                  selected={isSelected(selected, 'firewall', fw.id)}
                  onSelect={() => onSelect(isSelected(selected, 'firewall', fw.id) ? null : { type: 'firewall', data: fw as unknown as import('./DetailPanel').ResourceData })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 1. LOAD BALANCERS (nested tree) ── */}
      {visibleTypes.lb && <>
        <SectionHeader
          icon="⬡" label="Load Balancers" color={NODE_COLORS.lb}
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
                        <ResourceRow type="lb" data={lb} indent={0}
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
                                  <ResourceRow type="backendService" data={bs} indent={1}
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
                                      vm => visibleStatuses[vm.status as keyof VisibleStatuses] !== false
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
                                            <ResourceRow type="instanceGroup" data={ig} indent={2}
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
                                                <ResourceRow key={vm.id} type="instance" data={vm} indent={3}
                                                  selected={isSelected(selected, 'instance', vm.id)}
                                                  onSelect={() => onSelect(isSelected(selected, 'instance', vm.id) ? null : { type: 'instance', data: vm, breadcrumb: [lb.name, bs.name, ig.name] })} />
                                              ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                  {bs.health_checks.map(hc => (
                                    <ResourceRow key={hc.id} type="healthCheck" data={hc} indent={2}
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
      {visibleTypes.backendService && <>
        <SectionHeader
          icon="◆" label="Backend Services" color={NODE_COLORS.backendService}
          count={visibleBs.length} total={topology.backend_services.length}
          collapsed={!!collapsed['bs']} onToggle={() => toggleSection('bs')} t={t}
        />
        {!collapsed['bs'] && (
          <div>
            {visibleBs.length === 0 ? noMatch
              : visibleBs.map(bs => (
                <ResourceRow key={bs.id} type="backendService" data={bs}
                  selected={isSelected(selected, 'backendService', bs.id)}
                  onSelect={() => onSelect(isSelected(selected, 'backendService', bs.id) ? null : { type: 'backendService', data: bs })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 3. INSTANCE GROUPS (flat) ── */}
      {visibleTypes.instanceGroup && <>
        <SectionHeader
          icon="▣" label="Instance Groups" color={NODE_COLORS.instanceGroup}
          count={visibleIg.length} total={topology.instance_groups.length}
          collapsed={!!collapsed['ig']} onToggle={() => toggleSection('ig')} t={t}
        />
        {!collapsed['ig'] && (
          <div>
            {visibleIg.length === 0 ? noMatch
              : visibleIg.map(ig => (
                <ResourceRow key={ig.id} type="instanceGroup" data={ig}
                  selected={isSelected(selected, 'instanceGroup', ig.id)}
                  onSelect={() => onSelect(isSelected(selected, 'instanceGroup', ig.id) ? null : { type: 'instanceGroup', data: ig })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 4. INSTANCES (flat) ── */}
      {visibleTypes.instance && <>
        <SectionHeader
          icon="●" label="Instances" color="#64748b"
          count={visibleVms.length} total={topology.instances.length}
          collapsed={!!collapsed['vm']} onToggle={() => toggleSection('vm')} t={t}
        />
        {!collapsed['vm'] && (
          <div>
            {visibleVms.length === 0 ? noMatch
              : visibleVms.map(vm => (
                <ResourceRow key={vm.id} type="instance" data={vm}
                  selected={isSelected(selected, 'instance', vm.id)}
                  onSelect={() => onSelect(isSelected(selected, 'instance', vm.id) ? null : { type: 'instance', data: vm })} />
              ))}
          </div>
        )}
      </>}

      {/* ── 5. HEALTH CHECKS (flat) ── */}
      {visibleTypes.healthCheck && <>
        <SectionHeader
          icon="♥" label="Health Checks" color={NODE_COLORS.healthCheck}
          count={visibleHcs.length} total={topology.health_checks.length}
          collapsed={!!collapsed['hc']} onToggle={() => toggleSection('hc')} t={t}
        />
        {!collapsed['hc'] && (
          <div>
            {visibleHcs.length === 0 ? noMatch
              : visibleHcs.map(hc => (
                <ResourceRow key={hc.id} type="healthCheck" data={hc}
                  selected={isSelected(selected, 'healthCheck', hc.id)}
                  onSelect={() => onSelect(isSelected(selected, 'healthCheck', hc.id) ? null : { type: 'healthCheck', data: hc })} />
              ))}
          </div>
        )}
      </>}

    </div>
  );
}
