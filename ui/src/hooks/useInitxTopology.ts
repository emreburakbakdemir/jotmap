import { useState, useEffect } from 'react';
import type { InitxTopology } from '../types/initx';

interface UseInitxTopologyResult {
    topology: InitxTopology | null;
    loading: boolean;
    error: string | null;
}

export function useInitxTopology(): UseInitxTopologyResult {
    const [topology, setTopology] = useState<InitxTopology | null>(null);
    const [loading, setLoading]   = useState(true);
    const [error, setError]       = useState<string | null>(null);

    useEffect(() => {
        setLoading(true);
        setError(null);

        const url = '/data/initx_topology.json';

        async function load(initial = false) {
            try {
                const res = await fetch(url, { cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data: InitxTopology = await res.json();
                setTopology(data);
                setError(null);
            } catch (err) {
                setError((err as Error).message);
            } finally {
                if (initial) setLoading(false);
            }
        }

        load(true);

        const interval = setInterval(() => load(false), 5000);
        return () => clearInterval(interval);
    }, []);

    return { topology, loading, error };
}
