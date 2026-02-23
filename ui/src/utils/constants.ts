export const THEME = {
  light: {
    bg:          '#ffffff',
    surface:     '#f8fafc',
    border:      '#e2e8f0',
    textPrimary: '#0f172a',
    textSecond:  '#334155',
    textMuted:   '#64748b',
    inputBg:     '#f8fafc',
    inputText:   '#334155',
  },
  dark: {
    bg:          '#0f172a',
    surface:     '#1e293b',
    border:      '#334155',
    textPrimary: '#f1f5f9',
    textSecond:  '#cbd5e1',
    textMuted:   '#64748b',
    inputBg:     '#1e293b',
    inputText:   '#cbd5e1',
  },
} as const;

// Border colors by resource type
export const NODE_COLORS = {
  lb:             '#3b82f6',   // blue-500
  backendService: '#8b5cf6',   // violet-500
  instanceGroup:  '#f59e0b',   // amber-500
  healthCheck:    '#14b8a6',   // teal-500
} as const;

// VM status colors
export const STATUS_COLORS = {
  RUNNING:    '#22c55e',   // green-500
  STOPPED:    '#eab308',   // yellow-500
  TERMINATED: '#ef4444',   // red-500
} as const;
