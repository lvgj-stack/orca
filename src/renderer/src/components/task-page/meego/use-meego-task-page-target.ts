import { useMemo } from 'react'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { LOCAL_MEEGO_TARGET } from '@/lib/work-items/meego/meego-connection-store'

/** Meego reads run on the host the Tasks page's own picker chose for account-backed sources. */
export function useMeegoTaskPageTarget(
  hostId: ExecutionHostId | null | undefined
): RuntimeClientTarget {
  return useMemo(() => ipcOrRuntimeTargetForHostId(hostId) ?? LOCAL_MEEGO_TARGET, [hostId])
}
