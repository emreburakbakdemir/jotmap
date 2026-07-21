import { useState, useCallback, useRef } from 'react';

interface DiscoverSummary {
    project_id: string;
    discovered_at: string;
    summary: {
        load_balancers: number;
        backend_services: number;
        instance_groups: number;
        instances: number;
        health_checks: number;
    };
}

interface UseDiscoverResult {
    discovering: boolean;
    progress: string[];
    summary: DiscoverSummary | null;
    error: string | null;
    discover: (projectId: string) => void;
    clearProgress: () => void;
}

export function useDiscover(onDone: () => void): UseDiscoverResult {
    const [discovering, setDiscovering] = useState(false);
    const [progress, setProgress]       = useState<string[]>([]);
    const [summary, setSummary]         = useState<DiscoverSummary | null>(null);
    const [error, setError]             = useState<string | null>(null);
    const esRef = useRef<EventSource | null>(null);

    const clearProgress = useCallback(() => setProgress([]), []);

    const discover = useCallback((projectId: string) => {
        if (esRef.current) esRef.current.close();

        setDiscovering(true);
        setProgress([]);
        setSummary(null);
        setError(null);

        const es = new EventSource(`/api/discover/stream?project_id=${encodeURIComponent(projectId)}`);
        esRef.current = es;

        es.addEventListener('message', e => {
            const line = (e.data as string).trim();
            if (line) setProgress(prev => [...prev, line]);
        });

        es.addEventListener('done', e => {
            es.close();
            setDiscovering(false);
            try {
                setSummary(JSON.parse(e.data as string));
            } catch { /* ignore parse error */ }
            onDone();
        });

        es.addEventListener('error', e => {
            es.close();
            setDiscovering(false);
            const msg = (e as MessageEvent).data as string | undefined;
            setError(msg ?? 'Discovery failed');
        });
    }, [onDone]);

    return { discovering, progress, summary, error, discover, clearProgress };
}
