import { useState, useMemo } from 'react';
import type { InitxTopology, HostRule } from '../types/initx';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';
import type { SelectedResource, ResourceType } from './DetailPanel';
import { INITX_NODE_COLORS, THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';

interface Props {
  topology: InitxTopology;
  search: string;
  visibleTypes: InitxVisibleTypes;
  selected: SelectedResource | null;
  onSelect: (resource: SelectedResource | null) => void;
}

function matches(name: string, search: string): boolean {
  if (search.length <= 1) return true;
  return name.toLowerCase().includes(search.toLowerCase());
}

function ruleMatchesSearch(rule: HostRule, search: string): boolean {
  if (search.length <= 1) return true;
  if (matches(rule.pattern, search)) return true;
  if (rule.supervisor?.some(sv => matches(sv.name, search))) return true;
  if (rule.app_config) {
    if (matches(rule.app_config.name, search)) return true;
    if (rule.app_config.use?.some(inc => matches(inc.name, search))) return true;
    if (rule.app_config.mods?.some(mod => matches(mod.name, search))) return true;
  }
  return false;
}

function isSelected(selected: SelectedResource | null, type: string, name: string): boolean {
  if (!selected) return false;
  const d = selected.data as unknown as Record<string, unknown>;
  return selected.type === type && ((d.name as string) ?? (d.pattern as string)) === name;
}

// --- Shared row component ---
function Row({
  icon, name, color, indent, selected: sel, onClick, badge, chips, t,
}: {
  icon: string; name: string; color: string; indent: number;
  selected: boolean; onClick: () => void;
  badge?: { text: string; color: string } | null;
  chips?: string[];
  t: typeof THEME.light | typeof THEME.dark;
}) {
  const basePadding = 16 + indent * 20;
  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: `7px 16px 7px ${basePadding}px`,
        cursor: 'pointer',
        userSelect: 'none',
        borderLeft: `3px solid ${sel ? color : 'transparent'}`,
        background: sel ? `${color}10` : 'transparent',
        transition: 'background 0.15s, border-color 0.15s',
      }}
    >
      <span style={{ color, fontSize: 11, width: 12, flexShrink: 0 }}>{icon}</span>
      <span style={{
        fontFamily: 'monospace', fontSize: 12, fontWeight: 600,
        color: t.textSecond, minWidth: 0, overflow: 'hidden',
        textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        flex: '0 0 auto', maxWidth: 260,
      }}>
        {name}
      </span>
      {badge && (
        <span style={{
          fontSize: 9, padding: '1px 5px', borderRadius: 3,
          background: `${badge.color}20`, color: badge.color, fontWeight: 600,
        }}>
          {badge.text}
        </span>
      )}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', flex: 1 }}>
        {chips?.map(chip => (
          <span key={chip} style={{
            fontSize: 10, fontFamily: 'monospace', color: t.textMuted,
            background: t.border, padding: '1px 6px', borderRadius: 3,
          }}>
            {chip}
          </span>
        ))}
      </div>
    </div>
  );
}

// --- Section header ---
function SectionHeader({
  icon, label, color, count, total, collapsed, onToggle, t,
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

export function InitxResourceBrowser({ topology, search, visibleTypes, selected, onSelect }: Props) {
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

  function sel(type: ResourceType, data: SelectedResource['data'], id: string) {
    return () => {
      openChildren(id);
      const d = data as unknown as Record<string, unknown>;
      const name = (d.name as string) ?? (d.pattern as string);
      onSelect(isSelected(selected, type, name) ? null : { type, data });
    };
  }

  // --- filtered data ---
  const visibleRules = useMemo(
    () => topology.host_rules.filter(r => ruleMatchesSearch(r, search)),
    [topology, search],
  );

  const allSupervisors = useMemo(() => {
    const result: { sv: { name: string; remove: boolean; hostPattern: string }; rule: HostRule }[] = [];
    for (const rule of topology.host_rules) {
      for (const sv of rule.supervisor ?? []) {
        result.push({ sv: { ...sv, hostPattern: rule.pattern }, rule });
      }
    }
    return result;
  }, [topology]);

  const visibleSupervisors = useMemo(
    () => allSupervisors.filter(({ sv }) => matches(sv.name, search)),
    [allSupervisors, search],
  );

  const visibleAppConfigs = useMemo(
    () => topology.app_configs.filter(ac => matches(ac.name, search)),
    [topology, search],
  );

  const visibleIncludes = useMemo(
    () => topology.includes.filter(inc => matches(inc.name, search)),
    [topology, search],
  );

  const allMods = useMemo(() => {
    const seen = new Set<string>();
    const result: { name: string; version: string }[] = [];
    for (const ac of topology.app_configs) {
      for (const mod of ac.mods ?? []) {
        if (!seen.has(mod.name)) {
          seen.add(mod.name);
          result.push(mod);
        }
      }
    }
    return result;
  }, [topology]);

  const visibleMods = useMemo(
    () => allMods.filter(mod => matches(mod.name, search)),
    [allMods, search],
  );

  // Auto-expand matching paths
  useMemo(() => {
    if (search.length <= 1) return;
    const toOpen = new Set<string>();
    visibleRules.forEach((rule, i) => {
      const ruleId = `hr-${i}`;
      toOpen.add(ruleId);
      if (rule.app_config) {
        const acId = `ac-tree-${ruleId}-${rule.app_config.name}`;
        if (rule.app_config.use?.some(inc => matches(inc.name, search)) ||
            rule.app_config.mods?.some(mod => matches(mod.name, search))) {
          toOpen.add(acId);
        }
      }
    });
    setOpenIds(prev => new Set([...prev, ...toOpen]));
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const noMatch = <div style={{ padding: '12px 16px', fontSize: 11, color: t.textMuted }}>No matches</div>;

  return (
    <div style={{ flex: 1, height: '100%', overflowY: 'auto', background: t.surface, fontFamily: 'monospace' }}>

      {/* ── 1. HOST RULES (nested tree) ── */}
      {visibleTypes.initxHostRule && <>
        <SectionHeader
          icon="◈" label="Host Rules" color={INITX_NODE_COLORS.initxHostRule}
          count={visibleRules.length} total={topology.host_rules.length}
          collapsed={!!collapsed['hr']} onToggle={() => toggleSection('hr')} t={t}
        />
        {!collapsed['hr'] && (
          <div>
            {visibleRules.length === 0 ? noMatch
              : visibleRules.map((rule, i) => {
                const ruleId = `hr-${i}`;
                const ruleOpen = isOpen(ruleId);
                const runCount = rule.run?.length ?? 0;
                const chips: string[] = [];
                if (rule.continue) chips.push('continue');
                if (runCount > 0) chips.push(`${runCount} script${runCount > 1 ? 's' : ''}`);
                if (rule.registry) chips.push(rule.registry);

                return (
                  <div key={ruleId} style={{ borderBottom: `1px solid ${t.border}` }}>
                    <div style={{ display: 'flex', alignItems: 'stretch' }}>
                      {(rule.supervisor?.length || rule.app_config) ? (
                        <button onClick={e => toggleChildren(ruleId, e)}
                          style={toggleBtnStyle(ruleOpen ? INITX_NODE_COLORS.initxHostRule : t.textMuted, t.border)}>
                          {ruleOpen ? '▼' : '▶'}
                        </button>
                      ) : (
                        <span style={{ width: 25, flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1 }}>
                        <Row icon="◈" name={rule.pattern} color={INITX_NODE_COLORS.initxHostRule}
                          indent={0} selected={isSelected(selected, 'initxHostRule', rule.pattern)}
                          onClick={sel('initxHostRule', rule as any, ruleId)}
                          chips={chips} t={t} />
                      </div>
                    </div>

                    {ruleOpen && (
                      <div style={{ borderLeft: `2px solid ${INITX_NODE_COLORS.initxHostRule}20`, marginLeft: 24 }}>
                        {/* Supervisors */}
                        {visibleTypes.initxSupervisor && rule.supervisor?.map(sv => (
                          <Row key={sv.name} icon="▸" name={sv.name}
                            color={sv.remove ? '#ef4444' : INITX_NODE_COLORS.initxSupervisor}
                            indent={1}
                            selected={isSelected(selected, 'initxSupervisor', sv.name)}
                            onClick={sel('initxSupervisor', { ...sv, hostPattern: rule.pattern } as any, `sv-${sv.name}`)}
                            badge={sv.remove ? { text: 'rm', color: '#ef4444' } : null}
                            t={t} />
                        ))}

                        {/* AppConfig */}
                        {visibleTypes.initxAppConfig && rule.app_config && (() => {
                          const ac = rule.app_config!;
                          const acId = `ac-tree-${ruleId}-${ac.name}`;
                          const acOpen = isOpen(acId);
                          const acChips: string[] = [];
                          const useCount = ac.use?.length ?? 0;
                          const modCount = ac.mods?.length ?? 0;
                          const aptInstall = ac.apt?.install?.length ?? 0;
                          const aptPurge = ac.apt?.purge?.length ?? 0;
                          const pathCount = ac.paths?.length ?? 0;
                          const userCount = ac.users?.length ?? 0;
                          if (useCount > 0) acChips.push(`${useCount} inc`);
                          if (modCount > 0) acChips.push(`${modCount} mod`);
                          if (aptInstall > 0) acChips.push(`${aptInstall} apt`);
                          if (aptPurge > 0) acChips.push(`${aptPurge} purge`);
                          if (pathCount > 0) acChips.push(`${pathCount} path`);
                          if (userCount > 0) acChips.push(`${userCount} user`);

                          const hasChildren = useCount > 0 || modCount > 0;

                          return (
                            <div>
                              <div style={{ display: 'flex', alignItems: 'stretch' }}>
                                {hasChildren ? (
                                  <button onClick={e => toggleChildren(acId, e)}
                                    style={toggleBtnStyle(acOpen ? INITX_NODE_COLORS.initxAppConfig : t.textMuted, t.border)}>
                                    {acOpen ? '▼' : '▶'}
                                  </button>
                                ) : (
                                  <span style={{ width: 25, flexShrink: 0 }} />
                                )}
                                <div style={{ flex: 1 }}>
                                  <Row icon="◇" name={ac.name} color={INITX_NODE_COLORS.initxAppConfig}
                                    indent={1}
                                    selected={isSelected(selected, 'initxAppConfig', ac.name)}
                                    onClick={sel('initxAppConfig', ac as any, acId)}
                                    chips={acChips} t={t} />
                                </div>
                              </div>

                              {acOpen && (
                                <div style={{ borderLeft: `2px solid ${INITX_NODE_COLORS.initxAppConfig}20`, marginLeft: 44 }}>
                                  {/* Includes */}
                                  {visibleTypes.initxInclude && ac.use?.map(inc => (
                                    <Row key={inc.name} icon="↗" name={inc.name}
                                      color={INITX_NODE_COLORS.initxInclude} indent={0}
                                      selected={isSelected(selected, 'initxInclude', inc.name)}
                                      onClick={sel('initxInclude', inc as any, `inc-${inc.name}`)}
                                      chips={inc.apt?.install?.length ? [`${inc.apt.install.length} apt`] : []}
                                      t={t} />
                                  ))}
                                  {/* Mods */}
                                  {visibleTypes.initxMod && ac.mods?.map(mod => (
                                    <Row key={mod.name} icon="⬡" name={mod.name}
                                      color={INITX_NODE_COLORS.initxMod} indent={0}
                                      selected={isSelected(selected, 'initxMod', mod.name)}
                                      onClick={sel('initxMod', mod as any, `mod-${mod.name}`)}
                                      chips={[mod.version]}
                                      t={t} />
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })
            }
          </div>
        )}
      </>}

      {/* ── 2. SUPERVISORS (flat) ── */}
      {visibleTypes.initxSupervisor && <>
        <SectionHeader
          icon="▸" label="Supervisors" color={INITX_NODE_COLORS.initxSupervisor}
          count={visibleSupervisors.length} total={allSupervisors.length}
          collapsed={!!collapsed['sv']} onToggle={() => toggleSection('sv')} t={t}
        />
        {!collapsed['sv'] && (
          <div>
            {visibleSupervisors.length === 0 ? noMatch
              : visibleSupervisors.map(({ sv }) => (
                <Row key={`${sv.hostPattern}-${sv.name}`} icon="▸" name={sv.name}
                  color={sv.remove ? '#ef4444' : INITX_NODE_COLORS.initxSupervisor}
                  indent={0}
                  selected={isSelected(selected, 'initxSupervisor', sv.name)}
                  onClick={() => {
                    onSelect(isSelected(selected, 'initxSupervisor', sv.name) ? null : { type: 'initxSupervisor', data: sv as any });
                  }}
                  badge={sv.remove ? { text: 'rm', color: '#ef4444' } : null}
                  chips={[sv.hostPattern]}
                  t={t} />
              ))}
          </div>
        )}
      </>}

      {/* ── 3. APP CONFIGS (flat) ── */}
      {visibleTypes.initxAppConfig && <>
        <SectionHeader
          icon="◇" label="App Configs" color={INITX_NODE_COLORS.initxAppConfig}
          count={visibleAppConfigs.length} total={topology.app_configs.length}
          collapsed={!!collapsed['ac']} onToggle={() => toggleSection('ac')} t={t}
        />
        {!collapsed['ac'] && (
          <div>
            {visibleAppConfigs.length === 0 ? noMatch
              : visibleAppConfigs.map(ac => {
                const chips: string[] = [];
                if (ac.use?.length) chips.push(`${ac.use.length} inc`);
                if (ac.mods?.length) chips.push(`${ac.mods.length} mod`);
                if (ac.apt?.install?.length) chips.push(`${ac.apt.install.length} apt`);
                if (ac.apt?.purge?.length) chips.push(`${ac.apt.purge.length} purge`);
                if (ac.paths?.length) chips.push(`${ac.paths.length} path`);
                if (ac.users?.length) chips.push(`${ac.users.length} user`);
                return (
                  <Row key={ac.name} icon="◇" name={ac.name}
                    color={INITX_NODE_COLORS.initxAppConfig} indent={0}
                    selected={isSelected(selected, 'initxAppConfig', ac.name)}
                    onClick={() => onSelect(isSelected(selected, 'initxAppConfig', ac.name) ? null : { type: 'initxAppConfig', data: ac as any })}
                    chips={chips} t={t} />
                );
              })}
          </div>
        )}
      </>}

      {/* ── 4. INCLUDES (flat) ── */}
      {visibleTypes.initxInclude && <>
        <SectionHeader
          icon="↗" label="Includes" color={INITX_NODE_COLORS.initxInclude}
          count={visibleIncludes.length} total={topology.includes.length}
          collapsed={!!collapsed['inc']} onToggle={() => toggleSection('inc')} t={t}
        />
        {!collapsed['inc'] && (
          <div>
            {visibleIncludes.length === 0 ? noMatch
              : visibleIncludes.map(inc => (
                <Row key={inc.name} icon="↗" name={inc.name}
                  color={INITX_NODE_COLORS.initxInclude} indent={0}
                  selected={isSelected(selected, 'initxInclude', inc.name)}
                  onClick={() => onSelect(isSelected(selected, 'initxInclude', inc.name) ? null : { type: 'initxInclude', data: inc as any })}
                  chips={inc.source ? [inc.source] : []}
                  t={t} />
              ))}
          </div>
        )}
      </>}

      {/* ── 5. MODS (flat) ── */}
      {visibleTypes.initxMod && <>
        <SectionHeader
          icon="⬡" label="Mods" color={INITX_NODE_COLORS.initxMod}
          count={visibleMods.length} total={allMods.length}
          collapsed={!!collapsed['mod']} onToggle={() => toggleSection('mod')} t={t}
        />
        {!collapsed['mod'] && (
          <div>
            {visibleMods.length === 0 ? noMatch
              : visibleMods.map(mod => (
                <Row key={mod.name} icon="⬡" name={mod.name}
                  color={INITX_NODE_COLORS.initxMod} indent={0}
                  selected={isSelected(selected, 'initxMod', mod.name)}
                  onClick={() => onSelect(isSelected(selected, 'initxMod', mod.name) ? null : { type: 'initxMod', data: mod as any })}
                  chips={[mod.version]}
                  t={t} />
              ))}
          </div>
        )}
      </>}

    </div>
  );
}
