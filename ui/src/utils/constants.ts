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
  firewall:       '#f43f5e',   // rose-500
} as const;

// VM status colors. Callers fall back to a neutral grey for anything absent
// here, so an unlisted status renders plainly rather than breaking.
export const STATUS_COLORS = {
  RUNNING:    '#22c55e',   // green-500
  STOPPED:    '#eab308',   // yellow-500
  TERMINATED: '#ef4444',   // red-500
  SUSPENDED:  '#f97316',   // orange-500
  SUSPENDING: '#fb923c',   // orange-400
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
  lb:             { width: 240, height: 115 },
  backendService: { width: 220, height: 125 },
  instanceGroup:  { width: 210, height: 115 },
  instance:       { width: 210, height: 120 },
  healthCheck:    { width: 220, height: 130 },
} as const;

// Dagre layout config
export const DAGRE_CONFIG = {
  rankdir: 'TB',
  nodesep: 50,
  ranksep: 120,
} as const;

// Status group headers above each block of unconnected instances
export const STATUS_GROUP_HEADER_HEIGHT = 34;
export const STATUS_GROUP_HEADER_GAP = 14;
export const STATUS_GROUP_GAP = 70;

// Edge styles by relationship type
export const EDGE_STYLES = {
  'lb-bs':  { stroke: '#6366f1', strokeWidth: 2 },
  'bs-ig':  { stroke: '#8b5cf6', strokeWidth: 2 },
  'ig-vm':  { stroke: '#94a3b8', strokeWidth: 1 },
  'bs-hc':  { stroke: '#14b8a6', strokeWidth: 1, strokeDasharray: '5,5' },
} as const;

// --- initx constants ---

export const INITX_NODE_COLORS = {
  initxRule:       '#3B8BD4',
  initxSupervisor: '#1D9E75',
  pkgxConfig:      '#7F77DD',
  initxInclude:    '#888780',
  initxMod:        '#D85A30',
} as const;

export const INITX_NODE_BG = {
  initxRule:       '#edf5fc',
  initxSupervisor: '#e8f7f1',
  pkgxConfig:      '#f0eefb',
  initxInclude:    '#f2f2f0',
  initxMod:        '#fceee8',
} as const;

export const INITX_NODE_BG_DARK = {
  initxRule:       '#1a2e4a',
  initxSupervisor: '#0d3329',
  pkgxConfig:      '#2a2450',
  initxInclude:    '#2a2a28',
  initxMod:        '#3d1f12',
} as const;

export const INITX_NODE_DIMENSIONS = {
  initxRule:       { width: 220, height: 80 },
  initxSupervisor: { width: 170, height: 55 },
  pkgxConfig:      { width: 200, height: 80 },
  initxInclude:    { width: 190, height: 60 },
  initxMod:        { width: 170, height: 50 },
} as const;

export const INITX_EDGE_STYLES = {
  'ir-sv':     { stroke: '#3B8BD4', strokeWidth: 1.5 },
  'ir-pkgx':   { stroke: '#7F77DD', strokeWidth: 1.5, strokeDasharray: '5,4' },
  'pkgx-inc':  { stroke: '#888780', strokeWidth: 1,   strokeDasharray: '4,3' },
  'pkgx-mod':  { stroke: '#D85A30', strokeWidth: 1 },
} as const;
