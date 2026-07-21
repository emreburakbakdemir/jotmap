import { useMemo, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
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

const nodeTypes = {
  lb: LBNode,
  backendService: BackendServiceNode,
  instanceGroup: InstanceGroupNode,
  instance: InstanceNode,
  healthCheck: HealthCheckNode,
};

interface Props {
  topology: Topology;
  search: string;
  visibleTypes: VisibleTypes;
  visibleStatuses: VisibleStatuses;
  selected: SelectedResource | null;
  onSelect: (resource: SelectedResource | null) => void;
}

function GraphViewInner({ topology, search, visibleTypes, visibleStatuses, selected, onSelect }: Props) {
  const { isDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  const { nodes: rawNodes, edges } = useMemo(
    () => buildGraphData({ topology, search, visibleTypes, visibleStatuses }),
    [topology, search, visibleTypes, visibleStatuses],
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

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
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
