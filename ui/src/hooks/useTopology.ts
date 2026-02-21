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

        fetch(`/data/topology_${project}.json`)
            .then(res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json();
            })
            .then((data: Topology) => {
                setTopology(data);
                setLoading(false);
            })
            .catch(err => {
                setError(err.message);
                setLoading(false);
            });
    }, [project]);

    return {topology, loading, error};
}