import { useMemo, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Panel,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { Topology } from '../types/topology';
import type { SelectedResource, ResourceType } from './DetailPanel';
import type { VisibleTypes, VisibleStatuses } from './Sidebar';
import { buildGraphData } from '../utils/buildGraphData';
import { applyDimming } from '../utils/dimNodes';
import { useTheme } from '../utils/theme';
import { THEME } from '../utils/constants';
import { LBNode } from './nodes/LBNode';
import { BackendServiceNode } from './nodes/BackendServiceNode';
import { InstanceGroupNode } from './nodes/InstanceGroupNode';
import { InstanceNode } from './nodes/InstanceNode';
import { HealthCheckNode } from './nodes/HealthCheckNode';
import { StatusGroupNode } from './nodes/StatusGroupNode';

const nodeTypes = {
  lb: LBNode,
  backendService: BackendServiceNode,
  instanceGroup: InstanceGroupNode,
  instance: InstanceNode,
  healthCheck: HealthCheckNode,
  statusGroup: StatusGroupNode,
};

interface Props {
  topology: Topology;
  search: string;
  visibleTypes: VisibleTypes;
  visibleStatuses: VisibleStatuses;
  unconnectedGridColumns: number | 'auto';
  onUnconnectedGridColumnsChange: (columns: number | 'auto') => void;
  selected: SelectedResource | null;
  onSelect: (resource: SelectedResource | null) => void;
}

function GraphViewInner({ topology, search, visibleTypes, visibleStatuses, unconnectedGridColumns, onUnconnectedGridColumnsChange, selected, onSelect }: Props) {
  const { isDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  const { nodes: rawNodes, edges, resolvedColumns } = useMemo(
    () => buildGraphData({ topology, search, visibleTypes, visibleStatuses, unconnectedGridColumns }),
    [topology, search, visibleTypes, visibleStatuses, unconnectedGridColumns],
  );

  const selectedNodeId = useMemo(() => {
    if (!selected) return null;
    return rawNodes.find(n =>
      n.data.resourceType === selected.type &&
      n.data.name === (selected.data as any).name,
    )?.id ?? null;
  }, [selected, rawNodes]);

  const { nodes, edges: dimmedEdges } = useMemo(
    () => applyDimming(rawNodes, edges, selectedNodeId),
    [rawNodes, edges, selectedNodeId],
  );

  const unconnectedCount = useMemo(
    () => rawNodes.filter(n => n.data.unconnected).length,
    [rawNodes],
  );

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    // Status headers are labels, not resources — clicking one selects nothing.
    if (node.type === 'statusGroup') return;
    const resourceType = node.data.resourceType as ResourceType;
    onSelect({ type: resourceType, data: node.data as any });
  }, [onSelect]);

  const handlePaneClick = useCallback(() => onSelect(null), [onSelect]);

  return (
    <div style={{ width: '100%', height: '100%', background: t.bg }}>
      <ReactFlow
        nodes={nodes}
        edges={dimmedEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.05}
        maxZoom={2}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        proOptions={{ hideAttribution: false }}
        colorMode={isDark ? 'dark' : 'light'}
      >
        {unconnectedCount > 0 && (
          <Panel position="top-left">
            <div style={{
              background: t.surface,
              border: `1px solid ${t.border}`,
              borderRadius: 6,
              padding: '8px 10px',
              fontFamily: 'monospace',
              fontSize: 11,
              color: t.textSecond,
              boxShadow: isDark ? '0 2px 8px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.10)',
            }}>
              <div style={{ color: t.textMuted, fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                Unconnected Instances
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <input
                  type="checkbox"
                  checked={unconnectedGridColumns === 'auto'}
                  onChange={e => onUnconnectedGridColumnsChange(
                    e.target.checked ? 'auto' : Math.max(1, resolvedColumns),
                  )}
                />
                <span>Auto fit width</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Per row</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  disabled={unconnectedGridColumns === 'auto'}
                  value={unconnectedGridColumns === 'auto' ? resolvedColumns : unconnectedGridColumns}
                  onChange={e => {
                    const value = parseInt(e.target.value, 10);
                    if (!Number.isNaN(value)) onUnconnectedGridColumnsChange(Math.min(50, Math.max(1, value)));
                  }}
                  style={{
                    width: 52,
                    padding: '3px 6px',
                    fontSize: 11,
                    fontFamily: 'monospace',
                    border: `1px solid ${t.border}`,
                    borderRadius: 4,
                    background: t.inputBg,
                    color: t.inputText,
                    opacity: unconnectedGridColumns === 'auto' ? 0.5 : 1,
                  }}
                />
                <span style={{ color: t.textMuted }}>of {unconnectedCount}</span>
              </label>
            </div>
          </Panel>
        )}
        <Background color={t.textMuted} gap={20} size={1} />
        <Controls />
        <MiniMap
          zoomable
          pannable
          style={{ background: t.surface }}
        />
      </ReactFlow>
    </div>
  );
}

export function GraphView(props: Props) {
  return (
    <ReactFlowProvider>
      <GraphViewInner {...props} />
    </ReactFlowProvider>
  );
}
