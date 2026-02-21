import { Handle, Position, type NodeProps } from 'reactflow';
import type { EmbeddedInstanceGroup } from '../../types/topology';
import { NODE_COLORS, NODE_BG } from '../../utils/constants';

export function InstanceGroupNode({ data }: NodeProps<EmbeddedInstanceGroup & { dimmed?: boolean }>) {
  const size = data.size ?? data.target_size ?? 0;

  return (
    <div style={{
      background: NODE_BG.instanceGroup,
      borderLeft: `4px solid ${NODE_COLORS.instanceGroup}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 190,
      fontSize: 12,
      fontFamily: 'monospace',
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      opacity: data.dimmed ? 0.2 : 1,
      transition: 'opacity 0.2s',
    }}>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />

      <div style={{ fontWeight: 700, marginBottom: 4, color: NODE_COLORS.instanceGroup }}>
        ▣ {data.name}
      </div>
      <div style={{ color: '#64748b' }}>
        {data.type} / size: {size}
      </div>
      <div style={{ color: '#64748b' }}>
        {data.zone}
      </div>
      <div style={{ color: '#94a3b8', marginTop: 4, fontSize: 11 }}>
        Instances: {data.instances?.length ?? 0}
      </div>
    </div>
  );
}