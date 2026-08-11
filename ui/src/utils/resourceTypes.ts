import type { Topology } from '../types/topology';
import type { InitxTopology } from '../types/initx';
import type { VisibleTypes } from '../components/Sidebar';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';

// How many resources of each type a topology holds. A project with nothing to
// report omits these lists entirely (the API sends null, not []), so every
// count is defaulted rather than read straight off `.length`.
export function countByType(topology: Topology | null): Record<keyof VisibleTypes, number> {
  return {
    firewall:       topology?.firewalls?.length ?? 0,
    lb:             topology?.load_balancers?.length ?? 0,
    backendService: topology?.backend_services?.length ?? 0,
    instanceGroup:  topology?.instance_groups?.length ?? 0,
    instance:       topology?.instances?.length ?? 0,
    healthCheck:    topology?.health_checks?.length ?? 0,
  };
}

export function countByInitxType(topology: InitxTopology | null): Record<keyof InitxVisibleTypes, number> {
  return {
    initxRule:       topology?.initx_rules.length ?? 0,
    initxSupervisor: topology?.initx_rules.reduce((sum, r) => sum + (r.supervisor?.length ?? 0), 0) ?? 0,
    pkgxConfig:      topology?.pkgx_configs.length ?? 0,
    initxInclude:    topology?.includes.length ?? 0,
    initxMod:        topology?.pkgx_configs.reduce((sum, pc) => sum + (pc.mods?.length ?? 0), 0) ?? 0,
  };
}

// Whether a type is actually shown, as opposed to merely switched on. A type
// the topology has none of is treated as hidden however its flag reads: the
// sidebar dims it and blanks its checkbox, and the views must agree or a
// blank box leaves an empty "No matches" section behind in the list.
//
// The flag itself is deliberately left untouched, so a type that gains
// resources in a later discovery returns to whatever the user last chose
// rather than staying switched off.
export function isTypeVisible<K extends string>(
  key: K,
  flags: Record<K, boolean>,
  counts: Record<K, number>,
): boolean {
  return flags[key] && counts[key] > 0;
}
