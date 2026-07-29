import type { Topology } from '../types/topology';

// Statuses are not a closed set: GCE reports transient states (SUSPENDING,
// PROVISIONING, STAGING, REPAIRING) alongside the settled ones, and a
// hardcoded list silently drops whatever it fails to mention. Visibility is
// therefore keyed by an open map, and an absent key means visible — a status
// nobody has modelled yet still shows up rather than vanishing from the graph.
export type VisibleStatuses = Record<string, boolean>;

// Rows that always appear in the filter list even at zero, so the sidebar
// keeps the same shape across projects. Anything else the topology contains
// is appended after these, in the order encountered.
export const BASELINE_STATUSES = [
  'RUNNING',
  'SUSPENDED',
  'TERMINATED',
  'STOPPED',
] as const;

export function isStatusVisible(status: string, visibleStatuses: VisibleStatuses): boolean {
  return visibleStatuses[status] !== false;
}

export function countByStatus(topology: Topology | null): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const status of BASELINE_STATUSES) counts[status] = 0;
  for (const vm of topology?.instances ?? []) {
    counts[vm.status] = (counts[vm.status] ?? 0) + 1;
  }
  return counts;
}

// Baseline first, then any extra statuses the data turned up, so a project
// with SUSPENDING gains a row without reordering the familiar ones.
export function statusFilterOrder(counts: Record<string, number>): string[] {
  const extras = Object.keys(counts)
    .filter(status => !BASELINE_STATUSES.includes(status as typeof BASELINE_STATUSES[number]))
    .sort();
  return [...BASELINE_STATUSES, ...extras];
}

export function formatStatusLabel(status: string): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}
