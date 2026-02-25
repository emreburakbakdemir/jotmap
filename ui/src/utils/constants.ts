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

// Node background colors (light theme)
export const NODE_BG = {
  lb:             '#eff6ff',
  backendService: '#f5f3ff',
  instanceGroup:  '#fffbeb',
  instance:       '#f8fafc',
  healthCheck:    '#f0fdfa',
} as const;

// Node background colors (dark theme)
export const NODE_BG_DARK = {
  lb:             '#1e3a5f',
  backendService: '#2d1b69',
  instanceGroup:  '#3d2e0a',
  instance:       '#1e293b',
  healthCheck:    '#0d3d38',
} as const;

// Node dimensions for dagre layout
export const NODE_DIMENSIONS = {
  lb:             { width: 220, height: 90 },
  backendService: { width: 200, height: 80 },
  instanceGroup:  { width: 190, height: 80 },
  instance:       { width: 180, height: 70 },
  healthCheck:    { width: 200, height: 90 },
} as const;

// Dagre layout config
export const DAGRE_CONFIG = {
  rankdir: 'LR',
  nodesep: 50,
  ranksep: 200,
} as const;

// Edge styles by relationship type
export const EDGE_STYLES = {
  'lb-bs':  { stroke: '#6366f1', strokeWidth: 2 },
  'bs-ig':  { stroke: '#8b5cf6', strokeWidth: 2 },
  'ig-vm':  { stroke: '#94a3b8', strokeWidth: 1 },
  'bs-hc':  { stroke: '#14b8a6', strokeWidth: 1, strokeDasharray: '5,5' },
} as const;
