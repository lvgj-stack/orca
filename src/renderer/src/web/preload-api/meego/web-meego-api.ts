import type { PreloadApi } from '../../../../../preload/api-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'

const MEEGO_NETWORK_TIMEOUT_MS = 45_000
const MEEGO_SETTINGS_TIMEOUT_MS = 15_000

function meegoCall<TResult>(
  method: string,
  params?: unknown,
  timeoutMs = MEEGO_NETWORK_TIMEOUT_MS
) {
  return callRuntimeResult<TResult>(`meego.${method}`, params, timeoutMs)
}

export function createWebMeegoApi(): PreloadApi['meego'] {
  return {
    status: () => meegoCall('status', undefined, MEEGO_SETTINGS_TIMEOUT_MS),
    startSignIn: (args) => meegoCall('startSignIn', args),
    pollSignIn: (args) => meegoCall('pollSignIn', args),
    cancelSignIn: async (args) => {
      await meegoCall('cancelSignIn', args, MEEGO_SETTINGS_TIMEOUT_MS)
    },
    disconnect: async () => {
      await meegoCall('disconnect', undefined, MEEGO_SETTINGS_TIMEOUT_MS)
    },
    listTodo: (args) => meegoCall('listTodo', args),
    workItem: (args) => meegoCall('workItem', args),
    addComment: (args) => meegoCall('addComment', args)
  }
}
