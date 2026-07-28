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
export function useTopology(): UseTopologyResult {
    const [topology, setTopology] = useState<Topology | null>(null);
    const [loading, setLoading]   = useState(true);
    const [error, setError]       = useState<string | null>(null);
    const [tick, setTick]         = useState(0);

    const refresh = useCallback(() => setTick(t => t + 1), []);

    useEffect(() => {
        setLoading(true);
        setError(null);

        fetch('/api/topology', { cache: 'no-store' })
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
    }, [tick]);

    return { topology, loading, error, refresh };
}
