import { useState, useEffect, useCallback, useRef } from 'react';

interface AuthStatus {
    ok: boolean;
    error?: string;
    gcloud_present: boolean;
    account?: string;
}

interface UseAuthStatusResult {
    status: AuthStatus | null;
    checking: boolean;
    loggingIn: boolean;
    revoking: boolean;
    loginProgress: string[];
    loginError: string | null;
    revokeError: string | null;
    recheck: () => void;
    login: () => void;
    revoke: () => void;
}

export function useAuthStatus(): UseAuthStatusResult {
    const [status, setStatus]               = useState<AuthStatus | null>(null);
    const [checking, setChecking]           = useState(true);
    const [loggingIn, setLoggingIn]         = useState(false);
    const [revoking, setRevoking]           = useState(false);
    const [loginProgress, setLoginProgress] = useState<string[]>([]);
    const [loginError, setLoginError]       = useState<string | null>(null);
    const [revokeError, setRevokeError]     = useState<string | null>(null);
    const [tick, setTick]                   = useState(0);
    const esRef = useRef<EventSource | null>(null);

    const recheck = useCallback(() => setTick(t => t + 1), []);

    useEffect(() => {
        setChecking(true);
        fetch('/api/auth/status', { cache: 'no-store' })
            .then(r => r.json() as Promise<AuthStatus>)
            .then(s => setStatus(s))
            .catch(() => setStatus({ ok: false, error: 'server unreachable', gcloud_present: false }))
            .finally(() => setChecking(false));
    }, [tick]);

    const login = useCallback(() => {
        if (esRef.current) esRef.current.close();
        setLoggingIn(true);
        setLoginProgress([]);
        setLoginError(null);

        const es = new EventSource('/api/auth/login/stream');
        esRef.current = es;

        es.addEventListener('message', e => {
            const line = (e.data as string).trim();
            if (line) setLoginProgress(prev => [...prev, line]);
        });

        es.addEventListener('done', () => {
            es.close();
            setLoggingIn(false);
            recheck();
        });

        es.addEventListener('error', e => {
            es.close();
            setLoggingIn(false);
            const msg = (e as MessageEvent).data as string | undefined;
            setLoginError(msg ?? 'Login failed');
        });
    }, [recheck]);

    const revoke = useCallback(() => {
        setRevoking(true);
        setRevokeError(null);
        fetch('/api/auth/revoke', { method: 'POST', cache: 'no-store' })
            .then(async r => {
                if (!r.ok) {
                    const body = await r.json() as { error?: string };
                    throw new Error(body.error ?? 'Revoke failed');
                }
            })
            .catch(e => setRevokeError((e as Error).message))
            .finally(() => {
                setRevoking(false);
                recheck();
            });
    }, [recheck]);

    return { status, checking, loggingIn, revoking, loginProgress, loginError, revokeError, recheck, login, revoke };
}
