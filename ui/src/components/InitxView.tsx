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
import type { InitxTopology } from '../types/initx';
import type { SelectedResource, ResourceType } from './DetailPanel';
import type { InitxVisibleTypes } from '../hooks/useInitxFilters';
import { buildInitxGraph } from '../utils/buildInitxGraph';
import { applyDimming } from '../utils/dimNodes';
import { useTheme } from '../utils/theme';
import { THEME } from '../utils/constants';
import { InitxHostRuleNode } from './nodes/InitxHostRuleNode';
import { InitxSupervisorNode } from './nodes/InitxSupervisorNode';
import { InitxAppConfigNode } from './nodes/InitxAppConfigNode';
import { InitxIncludeNode } from './nodes/InitxIncludeNode';
import { InitxModNode } from './nodes/InitxModNode';

const nodeTypes = {
  initxHostRule: InitxHostRuleNode,
  initxSupervisor: InitxSupervisorNode,
  initxAppConfig: InitxAppConfigNode,
  initxInclude: InitxIncludeNode,
  initxMod: InitxModNode,
};

interface Props {
  topology: InitxTopology;
  search: string;
  visibleTypes: InitxVisibleTypes;
  selected: SelectedResource | null;
  onSelect: (resource: SelectedResource | null) => void;
}

function InitxViewInner({ topology, search, visibleTypes, selected, onSelect }: Props) {
  const { isDark } = useTheme();
  const t = isDark ? THEME.dark : THEME.light;

  const { nodes: rawNodes, edges } = useMemo(
    () => buildInitxGraph({ topology, search, visibleTypes }),
    [topology, search, visibleTypes],
  );

  const selectedNodeId = useMemo(() => {
    if (!selected) return null;
    return rawNodes.find(n =>
      n.data.resourceType === selected.type &&
      n.data.name === (selected.data as any).name,
    )?.id ?? null;
  }, [selected, rawNodes]);

  const nodes = useMemo(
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
        edges={edges}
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

export function InitxView(props: Props) {
  return (
    <ReactFlowProvider>
      <InitxViewInner {...props} />
    </ReactFlowProvider>
  );
}
