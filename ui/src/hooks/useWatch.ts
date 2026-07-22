import { useState, useEffect, useCallback } from 'react';

export interface WatchStatus {
    watching: boolean;
    project_id?: string;
    interval_seconds?: number;
    next_run?: string;
    last_run?: string;
    run_count: number;
    last_error?: string;
}

export interface UseWatchResult {
    status: WatchStatus | null;
    starting: boolean;
    error: string | null;
    justDiscovered: boolean;
    startWatch: (projectId: string, intervalSeconds: number) => Promise<void>;
    stopWatch: () => Promise<void>;
}

const POLL_MS = 10_000;
const JUST_DISCOVERED_MS = 5_000;

export function useWatch(onDiscovered?: () => void): UseWatchResult {
    const [status, setStatus]   = useState<WatchStatus | null>(null);
    const [starting, setStarting] = useState(false);
    const [error, setError]     = useState<string | null>(null);
    const [justDiscovered, setJustDiscovered] = useState(false);

    const fetchStatus = useCallback(() => {
        fetch('/api/watch/status')
            .then(res => res.json() as Promise<WatchStatus>)
            .then(data => {
                setStatus(prev => {
                    if (prev?.watching && data.watching && data.run_count > prev.run_count) {
                        onDiscovered?.();
                        setJustDiscovered(true);
                        setTimeout(() => setJustDiscovered(false), JUST_DISCOVERED_MS);
                    }
                    return data;
                });
            })
            .catch(() => { /* ignore transient poll errors */ });
    }, [onDiscovered]);

    useEffect(() => {
        fetchStatus();
        const id = setInterval(fetchStatus, POLL_MS);
        return () => clearInterval(id);
    }, [fetchStatus]);

    const startWatch = useCallback(async (projectId: string, intervalSeconds: number) => {
        setStarting(true);
        setError(null);
        try {
            const res = await fetch('/api/watch/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project_id: projectId, interval_seconds: intervalSeconds }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? 'Failed to start watch mode');
            setStatus(data);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setStarting(false);
        }
    }, []);

    const stopWatch = useCallback(async () => {
        try {
            const res = await fetch('/api/watch/stop', { method: 'POST' });
            const data = await res.json();
            setStatus(data);
        } catch (err) {
            setError((err as Error).message);
        }
    }, []);

    return { status, starting, error, justDiscovered, startWatch, stopWatch };
}