// Node dimensions (width x height in px)
export const NODE_DIMENSIONS = {
    lb:                 { width: 220, height: 90 },
    backendService:     { width: 200, height: 80 },
    instanceGroup:      { width: 190, height: 80 },
    instance:           { width: 180, height: 80 },
    healthCheck:        { width: 200, height: 90 },
} as const;

// Dagre layout config
export const DAGRE_CONFIG = {
    rankdir: 'LR',      // left to right
    nodesep: 50,        // vertical gap between nodes in the same column
    ranksep: 200,       // horizontal gap between columns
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

// Background colors by resource type
export const NODE_BG = {
  lb:             '#eff6ff',   // blue-50
  backendService: '#f5f3ff',   // violet-50
  instanceGroup:  '#fffbeb',   // amber-50
  instance:       '#f8fafc',   // slate-50
  healthCheck:    '#f0fdfa',   // teal-50
} as const;

// Edge styles by connection type
export const EDGE_STYLES = {
  'lb-bs':  { stroke: '#6366f1', strokeWidth: 2, strokeDasharray: undefined },
  'bs-ig':  { stroke: '#8b5cf6', strokeWidth: 2, strokeDasharray: undefined },
  'ig-vm':  { stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 3' },
  'lb-hc':  { stroke: '#14b8a6', strokeWidth: 1, strokeDasharray: '2 3' },
} as const;

// Edge labels
export const EDGE_LABELS = {
  'lb-bs': 'backend',
  'bs-ig': 'group',
  'ig-vm': 'instance',
  'lb-hc': 'health check',
} as const;

// Edge label styles
export const EDGE_LABEL_STYLE = {
  fontSize: 10,
  fill: '#94a3b8',
} as const;

export const EDGE_LABEL_BG_STYLE = {
  fill: '#0f172a',
  opacity: 0.8,
} as const;