import { splitOnMatch } from '../utils/searchMatch';
import { useTheme } from '../utils/theme';

interface Props {
  /** Text to render. */
  text: string;
  /** Already-normalized search term — see normalizeSearch. */
  needle: string;
}

/**
 * Renders text with the active search term highlighted, so the field that
 * caused a resource to surface is obvious at a glance. Falls through to plain
 * text when nothing matches, keeping the common (empty search) case cheap.
 */
export function Highlight({ text, needle }: Props) {
  const { isDark } = useTheme();
  const segments = splitOnMatch(text, needle);
  if (segments.length === 1 && !segments[0].match) return <>{text}</>;

  return (
    <>
      {segments.map((seg, i) => seg.match ? (
        <mark
          key={i}
          style={{
            background: isDark ? '#facc1540' : '#fef08a',
            color: 'inherit',
            borderRadius: 2,
            padding: '0 1px',
            fontWeight: 700,
          }}
        >
          {seg.text}
        </mark>
      ) : (
        <span key={i}>{seg.text}</span>
      ))}
    </>
  );
}
