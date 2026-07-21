import { useState, useEffect, useRef } from 'react';
import { THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';
import { useDiscover } from '../hooks/useDiscover';
import { useAuthStatus } from '../hooks/useAuthStatus';

interface Props {
    onDiscovered: () => void;
    onClose: () => void;
}

export function DiscoverPanel({ onDiscovered, onClose }: Props) {
    const { isDark } = useTheme();
    const t = isDark ? THEME.dark : THEME.light;
    const [projectId, setProjectId] = useState('');
    const logRef    = useRef<HTMLDivElement>(null);
    const loginRef  = useRef<HTMLDivElement>(null);

    const { discovering, progress, summary, error, discover } = useDiscover(onDiscovered);
    const { status, checking, loggingIn, revoking, loginProgress, loginError, revokeError, login, revoke } = useAuthStatus();

    useEffect(() => {
        if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    }, [progress]);

    useEffect(() => {
        if (loginRef.current) loginRef.current.scrollTop = loginRef.current.scrollHeight;
    }, [loginProgress]);

    const authed = status?.ok === true;

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 50,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0,0,0,0.45)',
        }} onClick={onClose}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: 520, maxWidth: '95vw',
                    background: t.bg,
                    border: `1px solid ${t.border}`,
                    borderRadius: 8,
                    fontFamily: 'monospace',
                    overflow: 'hidden',
                    boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
                }}
            >
                {/* Header */}
                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '14px 18px',
                    borderBottom: `1px solid ${t.border}`,
                    background: t.surface,
                }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: t.textPrimary }}>
                        ⬡ Run Discovery
                    </span>
                    <button onClick={onClose} style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        color: t.textMuted, fontSize: 18, lineHeight: 1, padding: '2px 6px',
                    }}>×</button>
                </div>

                {/* Auth status row */}
                <div style={{
                    padding: '10px 18px',
                    borderBottom: `1px solid ${t.border}`,
                    display: 'flex', flexDirection: 'column', gap: 6,
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 10, color: t.textMuted, fontFamily: 'monospace', flex: 1 }}>
                            GCP Auth
                        </span>
                        {checking ? (
                            <span style={{ fontSize: 10, color: t.textMuted }}>checking...</span>
                        ) : authed ? (
                            <>
                                <span style={{ fontSize: 10, color: '#22c55e', fontWeight: 600 }}>● authenticated</span>
                                {status?.account && (
                                    <span style={{ fontSize: 10, color: t.textMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
                                        {status.account}
                                    </span>
                                )}
                                <button
                                    onClick={revoke}
                                    disabled={revoking}
                                    style={{
                                        padding: '3px 10px', fontSize: 10,
                                        fontFamily: 'monospace', fontWeight: 700,
                                        background: revoking ? t.border : '#ef444420',
                                        color: revoking ? t.textMuted : '#ef4444',
                                        border: '1px solid #ef444440', borderRadius: 3,
                                        cursor: revoking ? 'not-allowed' : 'pointer',
                                    }}
                                >
                                    {revoking ? 'logging out...' : 'log out'}
                                </button>
                            </>
                        ) : (
                            <>
                                <span style={{ fontSize: 10, color: '#ef4444' }}>
                                    ● {status?.error ?? 'not authenticated'}
                                </span>
                                {status?.gcloud_present ? (
                                    <button
                                        onClick={login}
                                        disabled={loggingIn}
                                        style={{
                                            padding: '3px 10px', fontSize: 10,
                                            fontFamily: 'monospace', fontWeight: 700,
                                            background: loggingIn ? t.border : '#f59e0b',
                                            color: loggingIn ? t.textMuted : '#000',
                                            border: 'none', borderRadius: 3,
                                            cursor: loggingIn ? 'not-allowed' : 'pointer',
                                        }}
                                    >
                                        {loggingIn ? 'logging in...' : 'gcloud login'}
                                    </button>
                                ) : (
                                    <span style={{ fontSize: 10, color: '#f59e0b' }}>gcloud not found</span>
                                )}
                            </>
                        )}
                    </div>

                    {/* Login progress log */}
                    {(loginProgress.length > 0 || loggingIn) && (
                        <div ref={loginRef} style={{
                            maxHeight: 100, overflowY: 'auto',
                            background: isDark ? '#0a0f1e' : '#f1f5f9',
                            border: `1px solid ${t.border}`, borderRadius: 4,
                            padding: '6px 10px', fontSize: 10,
                            color: isDark ? '#94a3b8' : '#475569', lineHeight: 1.6,
                        }}>
                            {loginProgress.map((line, i) => <div key={i}>{line}</div>)}
                            {loggingIn && <div style={{ color: '#f59e0b' }}>▌</div>}
                        </div>
                    )}
                    {loginError && (
                        <div style={{
                            fontSize: 10, color: '#ef4444',
                            background: '#ef444415', border: '1px solid #ef444440',
                            borderRadius: 3, padding: '4px 8px',
                        }}>{loginError}</div>
                    )}
                    {revokeError && (
                        <div style={{
                            fontSize: 10, color: '#ef4444',
                            background: '#ef444415', border: '1px solid #ef444440',
                            borderRadius: 3, padding: '4px 8px',
                        }}>{revokeError}</div>
                    )}
                </div>

                {/* Input row */}
                <div style={{ padding: '16px 18px', display: 'flex', gap: 8 }}>
                    <input
                        type="text"
                        placeholder="GCP project ID"
                        value={projectId}
                        onChange={e => setProjectId(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && projectId && !discovering && authed && discover(projectId)}
                        disabled={discovering || !authed}
                        style={{
                            flex: 1,
                            padding: '7px 10px',
                            fontSize: 12,
                            fontFamily: 'monospace',
                            background: t.surface,
                            color: t.inputText,
                            border: `1px solid ${t.border}`,
                            borderRadius: 4,
                            outline: 'none',
                            opacity: authed ? 1 : 0.5,
                        }}
                    />
                    <button
                        onClick={() => discover(projectId)}
                        disabled={!projectId || discovering || !authed}
                        style={{
                            padding: '7px 16px',
                            fontSize: 12,
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            background: discovering || !projectId || !authed ? t.border : '#3b82f6',
                            color: discovering || !projectId || !authed ? t.textMuted : '#fff',
                            border: 'none',
                            borderRadius: 4,
                            cursor: discovering || !projectId || !authed ? 'not-allowed' : 'pointer',
                            transition: 'background 0.15s',
                        }}
                    >
                        {discovering ? 'Running...' : 'Discover'}
                    </button>
                </div>

                {/* Progress log */}
                {(progress.length > 0 || discovering) && (
                    <div
                        ref={logRef}
                        style={{
                            margin: '0 18px',
                            height: 200,
                            overflowY: 'auto',
                            background: isDark ? '#0a0f1e' : '#f1f5f9',
                            border: `1px solid ${t.border}`,
                            borderRadius: 4,
                            padding: '10px 12px',
                            fontSize: 11,
                            color: isDark ? '#94a3b8' : '#475569',
                            lineHeight: 1.6,
                        }}
                    >
                        {progress.map((line, i) => (
                            <div key={i}>{line}</div>
                        ))}
                        {discovering && (
                            <div style={{ color: '#3b82f6' }}>▌</div>
                        )}
                    </div>
                )}

                {/* Error */}
                {error && (
                    <div style={{
                        margin: '10px 18px',
                        padding: '8px 12px',
                        fontSize: 11,
                        color: '#ef4444',
                        background: '#ef444415',
                        border: '1px solid #ef444440',
                        borderRadius: 4,
                    }}>
                        {error}
                    </div>
                )}

                {/* Summary */}
                {summary && (
                    <div style={{
                        margin: '10px 18px',
                        padding: '10px 12px',
                        fontSize: 11,
                        color: '#22c55e',
                        background: '#22c55e15',
                        border: '1px solid #22c55e40',
                        borderRadius: 4,
                        lineHeight: 1.8,
                    }}>
                        <div style={{ fontWeight: 700, marginBottom: 4 }}>Discovery complete — {summary.project_id}</div>
                        <div>Load Balancers: {summary.summary.load_balancers}</div>
                        <div>Backend Services: {summary.summary.backend_services}</div>
                        <div>Instance Groups: {summary.summary.instance_groups}</div>
                        <div>Instances: {summary.summary.instances}</div>
                        <div>Health Checks: {summary.summary.health_checks}</div>
                    </div>
                )}

                <div style={{ height: 16 }} />
            </div>
        </div>
    );
}
