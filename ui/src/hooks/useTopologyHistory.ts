import { useState, useEffect, useCallback, useRef } from 'react';
import type { Topology } from '../types/topology';

export interface HistoryEntry {
    id: string;
    project_id: string;
    discovered_at: string;
}

export interface UseTopologyHistoryResult {
    entries: HistoryEntry[];
    selectedId: string | null;
    pinnedTopology: Topology | null;
    pinnedLoading: boolean;
    pinnedError: string | null;
    // True once the selected entry has aged out of `entries` (evicted by a
    // newer discovery) while still pinned in the display — selecting a
    // different entry at that point discards it for good, since the server
    // no longer retains it.
    isPinnedEvicted: boolean;
    selectEntry: (id: string | null) => void;
}

export function useTopologyHistory(liveTopology: Topology | null, correlateWith?: string | null): UseTopologyHistoryResult {
    const [entries, setEntries] = useState<HistoryEntry[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [pinnedTopology, setPinnedTopology] = useState<Topology | null>(null);
    const [pinnedLoading, setPinnedLoading] = useState(false);
    const [pinnedError, setPinnedError] = useState<string | null>(null);
    const pinnedIdRef = useRef<string | null>(null);

    // Listed across every project, not just the loaded one — snapshots of a
    // project you discovered earlier stay reachable after discovering another.
    const fetchEntries = useCallback(() => {
        fetch('/api/topology/history')
            .then(res => res.ok ? res.json() as Promise<HistoryEntry[]> : [])
            .then(setEntries)
            .catch(() => { /* ignore transient errors */ });
    }, []);

    // Refresh the list whenever a new live discovery lands, or the project changes.
    useEffect(() => {
        fetchEntries();
    }, [fetchEntries, liveTopology?.discovered_at]);

    // A pinned selection deliberately survives the live project changing.
    // Entries are listed across all projects and fetched by ID alone, so a
    // snapshot stays valid no matter what was discovered since — clearing it
    // here is what previously made history selections vanish on load.

    const selectEntry = useCallback((id: string | null) => {
        setSelectedId(id);
        if (id === null) {
            // "Latest (live)" swaps in immediately — the live topology is
            // already loaded, there's nothing to wait for.
            pinnedIdRef.current = null;
            setPinnedTopology(null);
            setPinnedError(null);
            setPinnedLoading(false);
            return;
        }
        pinnedIdRef.current = id;
        setPinnedLoading(true);
        setPinnedError(null);
        // Deliberately keep showing the previous pinnedTopology (or the live
        // one) until this fetch resolves, so the "discovered at" info and
        // the list/graph only change once the newly selected discovery has
        // actually loaded — not the instant the dropdown selection changes.
        const url = correlateWith
            ? `/api/topology/history/${encodeURIComponent(id)}?initx=${encodeURIComponent(correlateWith)}`
            : `/api/topology/history/${encodeURIComponent(id)}`;
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json() as Promise<Topology>;
            })
            .then(data => {
                if (pinnedIdRef.current === id) setPinnedTopology(data);
            })
            .catch(err => {
                if (pinnedIdRef.current === id) setPinnedError((err as Error).message);
            })
            .finally(() => {
                if (pinnedIdRef.current === id) setPinnedLoading(false);
            });
    }, [correlateWith]);

    // Re-fetch a pinned snapshot when the correlation target changes, so the
    // pinned view reflects the new target rather than staying on the old one.
    const initialRender = useRef(true);
    useEffect(() => {
        if (initialRender.current) {
            initialRender.current = false;
            return;
        }
        if (pinnedIdRef.current) selectEntry(pinnedIdRef.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [correlateWith]);

    const isPinnedEvicted = selectedId !== null && !entries.some(e => e.id === selectedId);

    return { entries, selectedId, pinnedTopology, pinnedLoading, pinnedError, isPinnedEvicted, selectEntry };
}
