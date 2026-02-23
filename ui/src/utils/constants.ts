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
