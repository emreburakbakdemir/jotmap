import { useState, useEffect, useCallback } from 'react';
import type { Topology } from '../types/topology';

interface UseTopologyResult {
    topology: Topology | null;
    loading: boolean;
    error: string | null;
    refresh: () => void;
}

// The server holds a single active topology (whatever was discovered last),
// so there is nothing to key this on — the project it belongs to is read off
// the response's own project_id.
//
// `correlateWith` names a saved initx config to enrich the response with. The
// server correlates a copy per request and leaves the stored snapshot
// untouched, so switching targets is free and never loses the pristine data.
export function useTopology(correlateWith?: string | null): UseTopologyResult {
    const [topology, setTopology] = useState<Topology | null>(null);
    const [loading, setLoading]   = useState(true);
    const [error, setError]       = useState<string | null>(null);
    const [tick, setTick]         = useState(0);

    const refresh = useCallback(() => setTick(t => t + 1), []);

    useEffect(() => {
        setLoading(true);
        setError(null);

        const url = correlateWith
            ? `/api/topology?initx=${encodeURIComponent(correlateWith)}`
            : '/api/topology';

        fetch(url, { cache: 'no-store' })
            .then(res => {
                if (res.status === 404) return null; // no topology yet
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json() as Promise<Topology>;
            })
            .then(data => {
                setTopology(data);
                setError(null);
            })
            .catch(err => setError((err as Error).message))
            .finally(() => setLoading(false));
    }, [tick, correlateWith]);

    return { topology, loading, error, refresh };
}
