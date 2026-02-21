import ReactFlow, { Background, Controls, MiniMap, type Node, type Edge } from "reactflow";
import 'reactflow/dist/style.css';
import { LBNode } from "./nodes/LBNode";
import { BackendServiceNode } from "./nodes/BackendServiceNode";
import { InstanceGroupNode } from "./nodes/InstanceGroupNode";
import { InstanceNode } from "./nodes/InstanceNode";
import { HealthCheckNode } from "./nodes/HealthCheckNode";

const nodeTypes = {
    lb:             LBNode,
    backendService: BackendServiceNode,
    instanceGroup:  InstanceGroupNode,
    instance:       InstanceNode,
    healthCheck:    HealthCheckNode,
};

interface Props {
    nodes: Node[];
    edges: Edge[];
    onNodeClick: (node: Node | null) => void;
}

export function TopologyCanvas({ nodes, edges, onNodeClick }: Props) {
    return (
        <div style={{ width: '100%', height: '100%' }}>
            <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.1 }}
                minZoom={0.1}
                maxZoom={2}
                onNodeClick={(_, node) => onNodeClick(node)}
                onPaneClick={() => onNodeClick(null)}
            >
                <Background />
                <Controls />
                <MiniMap nodeStrokeWidth={3} zoomable pannable />
            </ReactFlow>
        </div>
    );
}
