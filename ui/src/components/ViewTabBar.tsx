import { THEME } from '../utils/constants';
import { useTheme } from '../utils/theme';

export type ViewMode = 'list' | 'graph';

interface Props {
  activeTab: ViewMode;
  onTabChange: (tab: ViewMode) => void;
}

const tabs: { key: ViewMode; label: string; icon: string }[] = [
  { key: 'list',  label: 'List',  icon: '\u2630' },
  { key: 'graph', label: 'Graph', icon: '\u25C8' },
];

export function ViewTabBar({ activeTab, onTabChange }: Props) {
  const { isDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  return (
    <div style={{
      display: 'flex',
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
    </div>
  );
}
