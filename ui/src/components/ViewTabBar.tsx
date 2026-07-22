import { THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';

export type ViewMode = 'list' | 'graph';

interface Props {
  activeTab: ViewMode;
  onTabChange: (tab: ViewMode) => void;
  onDiscover?: () => void;
  watching?: boolean;
  justDiscovered?: boolean;
}

const tabs: { key: ViewMode; label: string; icon: string }[] = [
  { key: 'list',  label: 'List',  icon: '\u2630' },
  { key: 'graph', label: 'Graph', icon: '\u25C8' },
];

export function ViewTabBar({ activeTab, onTabChange, onDiscover, watching, justDiscovered }: Props) {
  const { isDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'stretch',
      borderBottom: `1px solid ${t.border}`,
      background: t.bg,
      flexShrink: 0,
    }}>
      {tabs.map(tab => (
        <button
          key={tab.key}
          onClick={() => onTabChange(tab.key)}
          style={{
            flex: 1,
            padding: '10px 16px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === tab.key
              ? '2px solid #3b82f6'
              : '2px solid transparent',
            color: activeTab === tab.key ? t.textPrimary : t.textMuted,
            fontWeight: activeTab === tab.key ? 700 : 400,
            cursor: 'pointer',
            fontFamily: 'monospace',
            fontSize: 12,
            letterSpacing: '0.5px',
          }}
        >
          {tab.icon} {tab.label}
        </button>
      ))}
      {onDiscover && (
        <button
          onClick={onDiscover}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            margin: '5px 8px',
            background: justDiscovered ? '#22c55e' : '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            fontFamily: 'monospace',
            fontSize: 11,
            fontWeight: 700,
            flexShrink: 0,
            letterSpacing: '0.3px',
            transition: 'background 0.3s ease',
          }}
        >
          {watching ? (
            <>
              <span style={{
                width: 7, height: 7, borderRadius: '50%',
                background: justDiscovered ? '#fff' : '#22c55e',
                boxShadow: justDiscovered ? '0 0 4px #fff' : '0 0 4px #22c55e',
                display: 'inline-block',
                animation: justDiscovered ? 'none' : 'jotmap-watch-pulse 1.6s ease-in-out infinite',
              }} />
              {justDiscovered ? 'Discovered!' : 'Watching'}
            </>
          ) : (
            <>⬡ Discover</>
          )}
        </button>
      )}
      <style>{`
        @keyframes jotmap-watch-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
      `}</style>
    </div>
  );
}
