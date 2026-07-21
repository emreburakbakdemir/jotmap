import { THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';

export type ViewMode = 'list' | 'graph';

interface Props {
  activeTab: ViewMode;
  onTabChange: (tab: ViewMode) => void;
  onDiscover?: () => void;
}

const tabs: { key: ViewMode; label: string; icon: string }[] = [
  { key: 'list',  label: 'List',  icon: '\u2630' },
  { key: 'graph', label: 'Graph', icon: '\u25C8' },
];

export function ViewTabBar({ activeTab, onTabChange, onDiscover }: Props) {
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
            padding: '8px 14px',
            margin: '5px 8px',
            background: '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            fontFamily: 'monospace',
            fontSize: 11,
            fontWeight: 700,
            flexShrink: 0,
            letterSpacing: '0.3px',
          }}
        >
          ⬡ Discover
        </button>
      )}
    </div>
  );
}
