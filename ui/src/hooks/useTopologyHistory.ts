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

export function useTopologyHistory(projectId: string, liveTopology: Topology | null): UseTopologyHistoryResult {
    const [entries, setEntries] = useState<HistoryEntry[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [pinnedTopology, setPinnedTopology] = useState<Topology | null>(null);
    const [pinnedLoading, setPinnedLoading] = useState(false);
    const [pinnedError, setPinnedError] = useState<string | null>(null);
    const pinnedIdRef = useRef<string | null>(null);

    const fetchEntries = useCallback(() => {
        if (!projectId) return;
        fetch(`/api/topology/history?project_id=${encodeURIComponent(projectId)}`)
            .then(res => res.ok ? res.json() as Promise<HistoryEntry[]> : [])
            .then(setEntries)
            .catch(() => { /* ignore transient errors */ });
    }, [projectId]);

    // Refresh the list whenever a new live discovery lands, or the project changes.
    useEffect(() => {
        fetchEntries();
    }, [fetchEntries, liveTopology?.discovered_at]);

    // Switching projects drops any pinned selection — it belonged to the old project.
    useEffect(() => {
        pinnedIdRef.current = null;
        setSelectedId(null);
        setPinnedTopology(null);
        setPinnedError(null);
        setPinnedLoading(false);
    }, [projectId]);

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
        fetch(`/api/topology/history/${encodeURIComponent(id)}?project_id=${encodeURIComponent(projectId)}`)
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
    }, [projectId]);

    const isPinnedEvicted = selectedId !== null && !entries.some(e => e.id === selectedId);

    return { entries, selectedId, pinnedTopology, pinnedLoading, pinnedError, isPinnedEvicted, selectEntry };
}
