import { useState, useEffect, useRef } from 'react';
import { THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';
import { useDiscover } from '../hooks/useDiscover';
import { useAuthStatus } from '../hooks/useAuthStatus';
import type { UseWatchResult } from '../hooks/useWatch';

interface Props {
    onDiscovered: () => void;
    onClose: () => void;
    watch: UseWatchResult;
    projectId: string;
    onProjectIdChange: (projectId: string) => void;
    consoleLines: string[];
    consoleProjectId: string | null;
}

const INTERVAL_PRESETS = [
    { label: '1 min', seconds: 60 },
    { label: '5 min', seconds: 300 },
    { label: '15 min', seconds: 900 },
    { label: '30 min', seconds: 1800 },
    { label: '1 hr', seconds: 3600 },
];

function formatClock(iso: string): string {
    return new Date(iso).toLocaleTimeString(undefined, {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });
}

export function DiscoverPanel({ onDiscovered, onClose, watch, projectId, onProjectIdChange, consoleLines, consoleProjectId }: Props) {
    const { isDark } = useTheme();
    const t = isDark ? THEME.dark : THEME.light;
    const [watchEnabled, setWatchEnabled] = useState(false);
    const [intervalSeconds, setIntervalSeconds] = useState(300);
    const consoleRef = useRef<HTMLDivElement>(null);
    const loginRef   = useRef<HTMLDivElement>(null);

    const { discovering, summary, error, discover } = useDiscover(onDiscovered);
    const { status, checking, loggingIn, revoking, loginProgress, loginError, revokeError, login, revoke } = useAuthStatus();

    const isWatching = watch.status?.watching ?? false;

    useEffect(() => {
        if (isWatching && watch.status?.project_id) {
            onProjectIdChange(watch.status.project_id);
            setWatchEnabled(true);
            if (watch.status.interval_seconds) setIntervalSeconds(watch.status.interval_seconds);
        }
    }, [isWatching, watch.status?.project_id, watch.status?.interval_seconds, onProjectIdChange]);

    function handleDiscoverClick() {
        if (watchEnabled) {
            watch.startWatch(projectId, intervalSeconds);
        } else {
            discover(projectId);
        }
    }

    useEffect(() => {
        if (consoleRef.current) consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }, [consoleLines]);

    useEffect(() => {
        if (loginRef.current) loginRef.current.scrollTop = loginRef.current.scrollHeight;
    }, [loginProgress]);

    const authed = status?.ok === true;
    const isLive = discovering || isWatching;

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 50,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0,0,0,0.45)',
        }} onClick={onClose}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: 720, maxWidth: '95vw',
                    height: '85vh', maxHeight: 820,
                    background: t.bg,
                    border: `1px solid ${t.border}`,
                    borderRadius: 8,
                    fontFamily: 'monospace',
                    display: 'flex',
                    flexDirection: 'column',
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
                    flexShrink: 0,
                }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: t.textPrimary }}>
                        ⬡ Run Discovery
                    </span>
                    <button onClick={onClose} style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        color: t.textMuted, fontSize: 18, lineHeight: 1, padding: '2px 6px',
                    }}>×</button>
                </div>

                {/* Scrollable controls */}
                <div style={{ overflowY: 'auto', flexShrink: 1 }}>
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
                    <div style={{ padding: '16px 18px 8px', display: 'flex', gap: 8 }}>
                        <input
                            type="text"
                            placeholder="GCP project ID"
                            value={projectId}
                            onChange={e => onProjectIdChange(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && projectId && !discovering && authed && handleDiscoverClick()}
                            disabled={discovering || !authed || isWatching}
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
                            onClick={handleDiscoverClick}
                            disabled={!projectId || discovering || !authed || watch.starting || isWatching}
                            style={{
                                padding: '7px 16px',
                                fontSize: 12,
                                fontFamily: 'monospace',
                                fontWeight: 700,
                                background: discovering || !projectId || !authed || isWatching ? t.border : '#3b82f6',
                                color: discovering || !projectId || !authed || isWatching ? t.textMuted : '#fff',
                                border: 'none',
                                borderRadius: 4,
                                cursor: discovering || !projectId || !authed || isWatching ? 'not-allowed' : 'pointer',
                                transition: 'background 0.15s',
                            }}
                        >
                            {discovering ? 'Running...' : watch.starting ? 'Starting...' : watchEnabled ? 'Start Watch' : 'Discover'}
                        </button>
                    </div>

                    {/* Watch mode row */}
                    <div style={{
                        padding: '0 18px 16px',
                        display: 'flex', alignItems: 'center', gap: 10,
                    }}>
                        <label style={{
                            display: 'flex', alignItems: 'center', gap: 6,
                            fontSize: 11, color: t.textMuted, cursor: isWatching ? 'default' : 'pointer',
                        }}>
                            <input
                                type="checkbox"
                                checked={watchEnabled}
                                disabled={isWatching}
                                onChange={e => setWatchEnabled(e.target.checked)}
                            />
                            Watch mode
                        </label>
                        {watchEnabled && (
                            <select
                                value={intervalSeconds}
                                disabled={isWatching}
                                onChange={e => setIntervalSeconds(Number(e.target.value))}
                                style={{
                                    padding: '4px 8px',
                                    fontSize: 11,
                                    fontFamily: 'monospace',
                                    background: t.surface,
                                    color: t.inputText,
                                    border: `1px solid ${t.border}`,
                                    borderRadius: 4,
                                    outline: 'none',
                                }}
                            >
                                {INTERVAL_PRESETS.map(p => (
                                    <option key={p.seconds} value={p.seconds}>every {p.label}</option>
                                ))}
                            </select>
                        )}
                        {isWatching && (
                            <>
                                <span style={{
                                    fontSize: 10, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4,
                                    color: '#22c55e',
                                }}>
                                    <span style={{
                                        width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display: 'inline-block',
                                        boxShadow: watch.justDiscovered ? '0 0 5px #22c55e' : undefined,
                                    }} />
                                    {watch.justDiscovered ? 'discovered just now' : `watching ${watch.status?.project_id}`}
                                </span>
                                <button
                                    onClick={() => { watch.stopWatch(); setWatchEnabled(false); }}
                                    style={{
                                        padding: '3px 10px', fontSize: 10,
                                        fontFamily: 'monospace', fontWeight: 700,
                                        background: '#ef444420', color: '#ef4444',
                                        border: '1px solid #ef444440', borderRadius: 3,
                                        cursor: 'pointer',
                                    }}
                                >
                                    stop
                                </button>
                            </>
                        )}
                    </div>
                    {isWatching && (watch.status?.last_run || watch.status?.next_run) && (
                        <div style={{ margin: '-10px 18px 14px', fontSize: 10, color: t.textMuted }}>
                            {watch.status?.last_run && (
                                <>Last discovery: {formatClock(watch.status.last_run)}{watch.status.run_count ? ` (run #${watch.status.run_count})` : ''} · </>
                            )}
                            {watch.status?.next_run && <>Next: {formatClock(watch.status.next_run)}</>}
                        </div>
                    )}
                    {watch.error && (
                        <div style={{
                            margin: '0 18px 12px',
                            padding: '8px 12px',
                            fontSize: 11,
                            color: '#ef4444',
                            background: '#ef444415',
                            border: '1px solid #ef444440',
                            borderRadius: 4,
                        }}>
                            {watch.error}
                        </div>
                    )}

                    {/* Error */}
                    {error && (
                        <div style={{
                            margin: '0 18px 12px',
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
                            margin: '0 18px 16px',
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
                </div>

                {/* Console — pinned to the bottom, grows to fill remaining space */}
                <div style={{
                    flex: 1,
                    minHeight: 160,
                    margin: '0 18px 18px',
                    marginTop: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    border: `1px solid ${t.border}`,
                    borderRadius: 4,
                    overflow: 'hidden',
                }}>
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        padding: '5px 10px',
                        background: t.surface,
                        borderBottom: `1px solid ${t.border}`,
                        fontSize: 10, color: t.textMuted, fontWeight: 600,
                        textTransform: 'uppercase', letterSpacing: '0.05em',
                        flexShrink: 0,
                    }}>
                        Console
                        {isLive && (
                            <span style={{
                                width: 5, height: 5, borderRadius: '50%',
                                background: '#3b82f6', display: 'inline-block',
                                animation: 'jotmap-console-pulse 1.4s ease-in-out infinite',
                            }} />
                        )}
                        {consoleProjectId && (
                            <span style={{ marginLeft: 'auto', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
                                {consoleProjectId}
                            </span>
                        )}
                    </div>
                    <div
                        ref={consoleRef}
                        style={{
                            flex: 1,
                            overflowY: 'auto',
                            background: isDark ? '#0a0f1e' : '#f1f5f9',
                            padding: '10px 12px',
                            fontSize: 11,
                            color: isDark ? '#94a3b8' : '#475569',
                            lineHeight: 1.6,
                        }}
                    >
                        {consoleLines.length === 0 ? (
                            <div style={{ color: t.textMuted, opacity: 0.6 }}>
                                {consoleProjectId ? 'Waiting for output...' : 'Run a discovery to see console output here.'}
                            </div>
                        ) : (
                            consoleLines.map((line, i) => <div key={i}>{line}</div>)
                        )}
                        {isLive && <div style={{ color: '#3b82f6' }}>▌</div>}
                    </div>
                </div>
                <style>{`
                    @keyframes jotmap-console-pulse {
                        0%, 100% { opacity: 1; }
                        50% { opacity: 0.3; }
                    }
                `}</style>
            </div>
        </div>
    );
}
