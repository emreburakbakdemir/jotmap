import { useState, useEffect } from 'react';
import type { Topology } from '../types/topology';

interface UseTopologyResult {
    topology: Topology | null;
    loading: boolean;
    error: string | null;
}

export function useTopology(project: string): UseTopologyResult {
    const [topology, setTopology] = useState<Topology | null>(null);
    const [loading, setLoading]   = useState(true);
    const [error, setError]       = useState<string | null>(null);

    useEffect(() => {
        setLoading(true);
        setError(null);

        const url = `/data/topology_${project}.json`;

        async function load(initial = false) {
            try {
                const res = await fetch(url, { cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data: Topology = await res.json();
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
    }, [project]);

    return { topology, loading, error };
}