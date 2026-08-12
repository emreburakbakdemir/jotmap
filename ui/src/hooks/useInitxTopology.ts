import { useState, useEffect, useCallback } from 'react';
import type { InitxTopology } from '../types/initx';

interface InitxStatus {
    configured: boolean;
    path?: string;
    apps_dir?: string;
    includes_dir?: string;
}

export interface SavedInitx {
    name: string;
    path: string;
    apps_dir?: string;
    includes_dir?: string;
    uploaded?: boolean;
    readonly?: boolean;
}

export interface UseInitxTopologyResult {
    topology: InitxTopology | null;
    loading: boolean;
    configured: boolean;
    configuredPath: string | null;
    configuring: boolean;
    configureError: string | null;
    configure: (path: string, appsDir?: string, includesDir?: string) => Promise<void>;

    saved: SavedInitx[];
    activeSaved: string | null;
    autoCorrelate: boolean;
    setAutoCorrelate: (enabled: boolean) => Promise<void>;
    selectSaved: (name: string) => Promise<void>;
    saveCurrent: (name: string, path: string) => Promise<void>;
    deleteSaved: (name: string) => Promise<void>;
    uploadConfig: (file: File, name?: string) => Promise<void>;
}

// Shared by every mutating call: the server always answers with {"error": ...}
// on failure, so surface that rather than a bare status code.
async function throwIfNotOk(res: Response): Promise<void> {
    if (res.ok) return;
    const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(body.error ?? `HTTP ${res.status}`);
}

export function useInitxTopology(): UseInitxTopologyResult {
    const [topology, setTopology]             = useState<InitxTopology | null>(null);
    const [loading, setLoading]               = useState(true);
    const [configured, setConfigured]         = useState(false);
    const [configuredPath, setConfiguredPath] = useState<string | null>(null);
    const [configuring, setConfiguring]       = useState(false);
    const [configureError, setConfigureError] = useState<string | null>(null);
    const [tick, setTick]                     = useState(0);
    const [saved, setSaved]                   = useState<SavedInitx[]>([]);
    const [autoCorrelate, setAutoCorrelateState] = useState(false);

    useEffect(() => {
        let cancelled = false;

        // Any failure here (status unreachable, or a previously-valid config
        // that stopped working) falls back to the "not configured" empty
        // state with the retry form, rather than a blocking full-page error.
        async function load(initial: boolean) {
            if (initial) setLoading(true);
            try {
                // Saved configs are read alongside status so the picker stays
                // current even while nothing is loaded.
                const savedRes = await fetch('/api/initx/saved', { cache: 'no-store' });
                if (savedRes.ok) {
                    const store: { auto_correlate?: boolean; entries?: SavedInitx[] } = await savedRes.json();
                    if (cancelled) return;
                    setSaved(store.entries ?? []);
                    setAutoCorrelateState(!!store.auto_correlate);
                }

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
            await throwIfNotOk(res);
            setTick(t => t + 1);
        } catch (err) {
            setConfigureError((err as Error).message);
        } finally {
            setConfiguring(false);
        }
    }, []);

    // Wraps a mutation so every action reports through the same busy/error
    // state and refreshes on success.
    const run = useCallback(async (fn: () => Promise<void>) => {
        setConfiguring(true);
        setConfigureError(null);
        try {
            await fn();
            setTick(t => t + 1);
        } catch (err) {
            setConfigureError((err as Error).message);
        } finally {
            setConfiguring(false);
        }
    }, []);

    // Loading a saved config passes its own resolver directories, which the
    // plain path form cannot express.
    const selectSaved = useCallback(async (name: string) => {
        const entry = saved.find(e => e.name === name);
        if (!entry) {
            setConfigureError(`no saved config named "${name}"`);
            return;
        }
        await configure(entry.path, entry.apps_dir, entry.includes_dir);
    }, [saved, configure]);

    const saveCurrent = useCallback((name: string, path: string) => run(async () => {
        const res = await fetch('/api/initx/saved', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, path }),
        });
        await throwIfNotOk(res);
    }), [run]);

    const deleteSaved = useCallback((name: string) => run(async () => {
        const res = await fetch(`/api/initx/saved/${encodeURIComponent(name)}`, { method: 'DELETE' });
        await throwIfNotOk(res);
    }), [run]);

    const uploadConfig = useCallback((file: File, name?: string) => run(async () => {
        const form = new FormData();
        form.append('file', file);
        if (name) form.append('name', name);
        const res = await fetch('/api/initx/upload', { method: 'POST', body: form });
        await throwIfNotOk(res);

        // Load what was just uploaded, so the upload button is one action.
        const entry: SavedInitx = await res.json();
        const configureRes = await fetch('/api/initx/configure', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: entry.path, apps_dir: entry.apps_dir, includes_dir: entry.includes_dir }),
        });
        await throwIfNotOk(configureRes);
    }), [run]);

    const setAutoCorrelate = useCallback((enabled: boolean) => run(async () => {
        const res = await fetch('/api/initx/auto-correlate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled }),
        });
        await throwIfNotOk(res);
        setAutoCorrelateState(enabled);
    }), [run]);

    // Which saved entry the loaded config corresponds to, matched by path so
    // it also resolves a config loaded through the manual path form.
    const activeSaved = saved.find(e => e.path === configuredPath)?.name ?? null;

    return {
        topology, loading, configured, configuredPath, configuring, configureError, configure,
        saved, activeSaved, autoCorrelate, setAutoCorrelate,
        selectSaved, saveCurrent, deleteSaved, uploadConfig,
    };
}
