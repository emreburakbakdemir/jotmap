import { useState, useEffect, useCallback } from 'react';
import type { InitxTopology } from '../types/initx';

interface InitxStatus {
    configured: boolean;
    path?: string;
    apps_dir?: string;
    includes_dir?: string;
}

interface UseInitxTopologyResult {
    topology: InitxTopology | null;
    loading: boolean;
    configured: boolean;
    configuredPath: string | null;
    configuring: boolean;
    configureError: string | null;
    configure: (path: string, appsDir?: string, includesDir?: string) => Promise<void>;
}

export function useInitxTopology(): UseInitxTopologyResult {
    const [topology, setTopology]             = useState<InitxTopology | null>(null);
    const [loading, setLoading]               = useState(true);
    const [configured, setConfigured]         = useState(false);
    const [configuredPath, setConfiguredPath] = useState<string | null>(null);
    const [configuring, setConfiguring]       = useState(false);
    const [configureError, setConfigureError] = useState<string | null>(null);
    const [tick, setTick]                     = useState(0);

    useEffect(() => {
        let cancelled = false;

        // Any failure here (status unreachable, or a previously-valid config
        // that stopped working) falls back to the "not configured" empty
        // state with the retry form, rather than a blocking full-page error.
        async function load(initial: boolean) {
            if (initial) setLoading(true);
            try {
                const statusRes = await fetch('/api/initx/status', { cache: 'no-store' });
                const status: InitxStatus = await statusRes.json();
                if (cancelled) return;
                setConfiguredPath(status.path ?? null);

                if (!status.configured) {
                    setConfigured(false);
                    setTopology(null);
                    return;
                }

                const res = await fetch('/api/initx/topology', { cache: 'no-store' });
                if (!res.ok) {
                    const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
                    throw new Error(body.error ?? `HTTP ${res.status}`);
                }
                const data: InitxTopology = await res.json();
                if (cancelled) return;
                setConfigured(true);
                setTopology(data);
                setConfigureError(null);
            } catch (err) {
                if (cancelled) return;
                setConfigured(false);
                setTopology(null);
                setConfigureError((err as Error).message);
            } finally {
                if (initial && !cancelled) setLoading(false);
            }
        }

        load(true);

        const interval = setInterval(() => load(false), 5000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [tick]);

    const configure = useCallback(async (path: string, appsDir?: string, includesDir?: string) => {
        setConfiguring(true);
        setConfigureError(null);
        try {
            const res = await fetch('/api/initx/configure', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path, apps_dir: appsDir, includes_dir: includesDir }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
                throw new Error(body.error ?? `HTTP ${res.status}`);
            }
            setTick(t => t + 1);
        } catch (err) {
            setConfigureError((err as Error).message);
        } finally {
            setConfiguring(false);
        }
    }, []);

    return { topology, loading, configured, configuredPath, configuring, configureError, configure };
}
