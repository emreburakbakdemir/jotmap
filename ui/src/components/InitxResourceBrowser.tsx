import { useState, useMemo, useEffect } from 'react';
import type { InitxTopology, InitxRule } from '../types/initx';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';
import type { SelectedResource, ResourceType } from './DetailPanel';
import { INITX_NODE_COLORS, THEME } from '../utils/constants';
import { deepMatches, normalizeSearch } from '../utils/searchMatch';
import { Highlight } from './Highlight';
import { useTheme } from '../utils/theme';
import { countByInitxType, isTypeVisible } from '../utils/resourceTypes';

interface Props {
  topology: InitxTopology;
  search: string;
  visibleTypes: InitxVisibleTypes;
  selected: SelectedResource | null;
  onSelect: (resource: SelectedResource | null) => void;
}

// Search covers every field of a resource — a rule's supervisors, its pkgx
// config, that config's apt packages, mods, users and paths — not just names.
// Single-character input is ignored as too broad.
function needleOf(search: string): string {
  const needle = normalizeSearch(search);
  return needle.length <= 1 ? '' : needle;
}

function matches(resource: unknown, search: string): boolean {
  return deepMatches(resource, needleOf(search));
}

function ruleMatchesSearch(rule: InitxRule, search: string): boolean {
  return matches(rule, search);
}

function isSelected(selected: SelectedResource | null, type: string, name: string): boolean {
  if (!selected) return false;
  const d = selected.data as unknown as Record<string, unknown>;
  return selected.type === type && ((d.name as string) ?? (d.pattern as string)) === name;
}

// --- Shared row component ---
function Row({
  name, color, indent, selected: sel, onClick, badge, chips, needle = '', t,
}: {
  name: string; color: string; indent: number;
  selected: boolean; onClick: () => void;
  badge?: { text: string; color: string } | null;
  chips?: string[];
  /** Already-normalized search term, highlighted in the name and chips. */
  needle?: string;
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
      <span style={{
        fontFamily: 'monospace', fontSize: 12, fontWeight: 600,
        color: t.textSecond, minWidth: 0, overflow: 'hidden',
        textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        flex: '0 0 auto', maxWidth: 260,
      }}>
        <Highlight text={name} needle={needle} />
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
            <Highlight text={chip} needle={needle} />
          </span>
        ))}
      </div>
    </div>
  );
}

// --- Section header ---
function SectionHeader({
  label, color, count, total, collapsed, onToggle, t,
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

export function InitxResourceBrowser({ topology, search, visibleTypes, selected, onSelect }: Props) {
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
    () => topology.initx_rules.filter(r => ruleMatchesSearch(r, search)),
    [topology, search],
  );

  const allSupervisors = useMemo(() => {
    const result: { sv: { name: string; remove: boolean; hostPattern: string } }[] = [];
    for (const rule of topology.initx_rules) {
      for (const sv of rule.supervisor ?? []) {
        result.push({ sv: { ...sv, hostPattern: rule.pattern } });
      }
    }
    return result;
  }, [topology]);

  const visibleSupervisors = useMemo(
    () => allSupervisors.filter(({ sv }) => matches(sv, search)),
    [allSupervisors, search],
  );

  const visiblePkgxConfigs = useMemo(
    () => topology.pkgx_configs.filter(pc => matches(pc, search)),
    [topology, search],
  );

  const visibleIncludes = useMemo(
    () => topology.includes.filter(inc => matches(inc, search)),
    [topology, search],
  );

  const allMods = useMemo(() => {
    const seen = new Set<string>();
    const result: { name: string; version: string }[] = [];
    for (const pc of topology.pkgx_configs) {
      for (const mod of pc.mods ?? []) {
        if (!seen.has(mod.name)) {
          seen.add(mod.name);
          result.push(mod);
        }
      }
    }
    return result;
  }, [topology]);

  const visibleMods = useMemo(
    () => allMods.filter(mod => matches(mod, search)),
    [allMods, search],
  );

  useEffect(() => {
    if (search.length <= 1) return;
    const toOpen = new Set<string>();
    visibleRules.forEach((rule, i) => {
      const ruleId = `ir-${i}`;
      toOpen.add(ruleId);
      if (rule.pkgx_config) {
        const pcId = `pkgx-tree-${ruleId}-${rule.pkgx_config.name}`;
        if (rule.pkgx_config.use?.some(inc => matches(inc, search)) ||
            rule.pkgx_config.mods?.some(mod => matches(mod, search))) {
          toOpen.add(pcId);
        }
      }
    });
    setOpenIds(prev => new Set([...prev, ...toOpen]));
  }, [search, visibleRules]);

  const noMatch = <div style={{ padding: '12px 16px', fontSize: 11, color: t.textMuted }}>No matches</div>;

  // Top-level sections only: a type the config has none of is hidden rather
  // than left as an empty "No matches" section, matching the dimmed, blank
  // checkbox the sidebar draws for it. The nested uses below stay on the raw
  // flag — they gate children of a rule that does exist.
  const typeCounts = countByInitxType(topology);
  const show = (key: keyof InitxVisibleTypes) => isTypeVisible(key, visibleTypes, typeCounts);

  return (
    <div style={{ flex: 1, height: '100%', overflowY: 'auto', background: t.surface, fontFamily: 'monospace' }}>

      {/* -- 1. INITX RULES (nested tree) -- */}
      {show('initxRule') && <>
        <SectionHeader
          label="Initx Rules" color={INITX_NODE_COLORS.initxRule}
          count={visibleRules.length} total={topology.initx_rules.length}
          collapsed={!!collapsed['ir']} onToggle={() => toggleSection('ir')} t={t}
        />
        {!collapsed['ir'] && (
          <div>
            {visibleRules.length === 0 ? noMatch
              : visibleRules.map((rule, i) => {
                const ruleId = `ir-${i}`;
                const ruleOpen = isOpen(ruleId);
                const runCount = rule.run?.length ?? 0;
                const chips: string[] = [];
                if (rule.continue) chips.push('continue');
                if (runCount > 0) chips.push(`${runCount} script${runCount > 1 ? 's' : ''}`);
                if (rule.registry) chips.push(rule.registry);

                return (
                  <div key={ruleId} style={{ borderBottom: `1px solid ${t.border}` }}>
                    <div style={{ display: 'flex', alignItems: 'stretch' }}>
                      {(rule.supervisor?.length || rule.pkgx_config) ? (
                        <button onClick={e => toggleChildren(ruleId, e)}
                          style={toggleBtnStyle(ruleOpen ? INITX_NODE_COLORS.initxRule : t.textMuted, t.border)}>
                          {ruleOpen ? '▼' : '▶'}
                        </button>
                      ) : (
                        <span style={{ width: 25, flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1 }}>
                        <Row needle={needle} name={rule.pattern} color={INITX_NODE_COLORS.initxRule}
                          indent={0} selected={isSelected(selected, 'initxRule', rule.pattern)}
                          onClick={sel('initxRule', rule as any, ruleId)}
                          chips={chips} t={t} />
                      </div>
                    </div>

                    {ruleOpen && (
                      <div style={{ borderLeft: `2px solid ${INITX_NODE_COLORS.initxRule}20`, marginLeft: 24 }}>
                        {/* Supervisors */}
                        {visibleTypes.initxSupervisor && rule.supervisor?.map(sv => (
                          <Row needle={needle} key={sv.name} name={sv.name}
                            color={sv.remove ? '#ef4444' : INITX_NODE_COLORS.initxSupervisor}
                            indent={1}
                            selected={isSelected(selected, 'initxSupervisor', sv.name)}
                            onClick={sel('initxSupervisor', { ...sv, hostPattern: rule.pattern } as any, `sv-${sv.name}`)}
                            badge={sv.remove ? { text: 'rm', color: '#ef4444' } : null}
                            t={t} />
                        ))}

                        {/* PkgxConfig */}
                        {visibleTypes.pkgxConfig && rule.pkgx_config && (() => {
                          const pc = rule.pkgx_config!;
                          const pcId = `pkgx-tree-${ruleId}-${pc.name}`;
                          const pcOpen = isOpen(pcId);
                          const pcChips: string[] = [];
                          const useCount = pc.use?.length ?? 0;
                          const modCount = pc.mods?.length ?? 0;
                          const aptInstall = pc.apt?.install?.length ?? 0;
                          const aptPurge = pc.apt?.purge?.length ?? 0;
                          const pathCount = pc.paths?.length ?? 0;
                          const userCount = pc.users?.length ?? 0;
                          if (useCount > 0) pcChips.push(`${useCount} inc`);
                          if (modCount > 0) pcChips.push(`${modCount} mod`);
                          if (aptInstall > 0) pcChips.push(`${aptInstall} apt`);
                          if (aptPurge > 0) pcChips.push(`${aptPurge} purge`);
                          if (pathCount > 0) pcChips.push(`${pathCount} path`);
                          if (userCount > 0) pcChips.push(`${userCount} user`);

                          const hasChildren = useCount > 0 || modCount > 0;

                          return (
                            <div>
                              <div style={{ display: 'flex', alignItems: 'stretch' }}>
                                {hasChildren ? (
                                  <button onClick={e => toggleChildren(pcId, e)}
                                    style={toggleBtnStyle(pcOpen ? INITX_NODE_COLORS.pkgxConfig : t.textMuted, t.border)}>
                                    {pcOpen ? '▼' : '▶'}
                                  </button>
                                ) : (
                                  <span style={{ width: 25, flexShrink: 0 }} />
                                )}
                                <div style={{ flex: 1 }}>
                                  <Row needle={needle} name={pc.name} color={INITX_NODE_COLORS.pkgxConfig}
                                    indent={1}
                                    selected={isSelected(selected, 'pkgxConfig', pc.name)}
                                    onClick={sel('pkgxConfig', pc as any, pcId)}
                                    chips={pcChips} t={t} />
                                </div>
                              </div>

                              {pcOpen && (
                                <div style={{ borderLeft: `2px solid ${INITX_NODE_COLORS.pkgxConfig}20`, marginLeft: 44 }}>
                                  {/* Includes */}
                                  {visibleTypes.initxInclude && pc.use?.map(inc => (
                                    <Row needle={needle} key={inc.name} name={inc.name}
                                      color={INITX_NODE_COLORS.initxInclude} indent={0}
                                      selected={isSelected(selected, 'initxInclude', inc.name)}
                                      onClick={sel('initxInclude', inc as any, `inc-${inc.name}`)}
                                      chips={inc.apt?.install?.length ? [`${inc.apt.install.length} apt`] : []}
                                      t={t} />
                                  ))}
                                  {/* Mods */}
                                  {visibleTypes.initxMod && pc.mods?.map(mod => (
                                    <Row needle={needle} key={mod.name} name={mod.name}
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

      {/* -- 2. SUPERVISORS (flat) -- */}
      {show('initxSupervisor') && <>
        <SectionHeader
          label="Supervisors" color={INITX_NODE_COLORS.initxSupervisor}
          count={visibleSupervisors.length} total={allSupervisors.length}
          collapsed={!!collapsed['sv']} onToggle={() => toggleSection('sv')} t={t}
        />
        {!collapsed['sv'] && (
          <div>
            {visibleSupervisors.length === 0 ? noMatch
              : visibleSupervisors.map(({ sv }) => (
                <Row needle={needle} key={`${sv.hostPattern}-${sv.name}`} name={sv.name}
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

      {/* -- 3. PKGX CONFIGS (flat) -- */}
      {show('pkgxConfig') && <>
        <SectionHeader
          label="Pkgx Configs" color={INITX_NODE_COLORS.pkgxConfig}
          count={visiblePkgxConfigs.length} total={topology.pkgx_configs.length}
          collapsed={!!collapsed['pkgx']} onToggle={() => toggleSection('pkgx')} t={t}
        />
        {!collapsed['pkgx'] && (
          <div>
            {visiblePkgxConfigs.length === 0 ? noMatch
              : visiblePkgxConfigs.map(pc => {
                const chips: string[] = [];
                if (pc.use?.length) chips.push(`${pc.use.length} inc`);
                if (pc.mods?.length) chips.push(`${pc.mods.length} mod`);
                if (pc.apt?.install?.length) chips.push(`${pc.apt.install.length} apt`);
                if (pc.apt?.purge?.length) chips.push(`${pc.apt.purge.length} purge`);
                if (pc.paths?.length) chips.push(`${pc.paths.length} path`);
                if (pc.users?.length) chips.push(`${pc.users.length} user`);
                return (
                  <Row needle={needle} key={pc.name} name={pc.name}
                    color={INITX_NODE_COLORS.pkgxConfig} indent={0}
                    selected={isSelected(selected, 'pkgxConfig', pc.name)}
                    onClick={() => onSelect(isSelected(selected, 'pkgxConfig', pc.name) ? null : { type: 'pkgxConfig', data: pc as any })}
                    chips={chips} t={t} />
                );
              })}
          </div>
        )}
      </>}

      {/* -- 4. INCLUDES (flat) -- */}
      {show('initxInclude') && <>
        <SectionHeader
          label="Includes" color={INITX_NODE_COLORS.initxInclude}
          count={visibleIncludes.length} total={topology.includes.length}
          collapsed={!!collapsed['inc']} onToggle={() => toggleSection('inc')} t={t}
        />
        {!collapsed['inc'] && (
          <div>
            {visibleIncludes.length === 0 ? noMatch
              : visibleIncludes.map(inc => (
                <Row needle={needle} key={inc.name} name={inc.name}
                  color={INITX_NODE_COLORS.initxInclude} indent={0}
                  selected={isSelected(selected, 'initxInclude', inc.name)}
                  onClick={() => onSelect(isSelected(selected, 'initxInclude', inc.name) ? null : { type: 'initxInclude', data: inc as any })}
                  chips={inc.source ? [inc.source] : []}
                  t={t} />
              ))}
          </div>
        )}
      </>}

      {/* -- 5. MODS (flat) -- */}
      {show('initxMod') && <>
        <SectionHeader
          label="Mods" color={INITX_NODE_COLORS.initxMod}
          count={visibleMods.length} total={allMods.length}
          collapsed={!!collapsed['mod']} onToggle={() => toggleSection('mod')} t={t}
        />
        {!collapsed['mod'] && (
          <div>
            {visibleMods.length === 0 ? noMatch
              : visibleMods.map(mod => (
                <Row needle={needle} key={mod.name} name={mod.name}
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
