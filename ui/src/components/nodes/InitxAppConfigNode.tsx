import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { INITX_NODE_COLORS, INITX_NODE_BG, INITX_NODE_BG_DARK } from '../../utils/constants';
import { useTheme } from '../../utils/theme';

export function InitxAppConfigNode({ data }: NodeProps) {
  const { isDark } = useTheme();
  const dimmed = data.dimmed as boolean | undefined;
  const useCount = (data.use as unknown[] | undefined)?.length ?? 0;
  const modCount = (data.mods as unknown[] | undefined)?.length ?? 0;
  const apt = data.apt as { install?: string[]; purge?: string[] } | undefined;
  const aptInstall = apt?.install?.length ?? 0;
  const aptPurge = apt?.purge?.length ?? 0;
  const pathCount = (data.paths as unknown[] | undefined)?.length ?? 0;
  const userCount = (data.users as unknown[] | undefined)?.length ?? 0;

  return (
    <div style={{
      background: isDark ? INITX_NODE_BG_DARK.initxAppConfig : INITX_NODE_BG.initxAppConfig,
      borderLeft: `4px solid ${INITX_NODE_COLORS.initxAppConfig}`,
      borderRadius: 6,
      padding: '10px 14px',
      width: 200,
      fontSize: 11,
      fontFamily: 'monospace',
      boxShadow: isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.08)',
      opacity: dimmed ? 0.15 : 1,
      transition: 'opacity 0.2s',
      color: isDark ? '#cbd5e1' : '#334155',
    }}>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <div style={{ fontWeight: 700, marginBottom: 4, color: INITX_NODE_COLORS.initxAppConfig, fontSize: 12 }}>
        {'\u25C7'} {data.name as string}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 10, color: isDark ? '#94a3b8' : '#64748b' }}>
        {useCount > 0 && <span>{useCount} inc</span>}
        {modCount > 0 && <span>{modCount} mod</span>}
        {aptInstall > 0 && <span>{aptInstall} apt</span>}
        {aptPurge > 0 && <span>{aptPurge} purge</span>}
        {pathCount > 0 && <span>{pathCount} path</span>}
        {userCount > 0 && <span>{userCount} user</span>}
      </div>
    </div>
  );
}
