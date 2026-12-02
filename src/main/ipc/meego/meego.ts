import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  addMeegoComment,
  cancelMeegoSignIn,
  disconnectMeego,
  getMeegoStatus,
  getMeegoWorkItem,
  listMeegoTodo,
  meegoResult,
  pollMeegoSignIn,
  startMeegoSignIn
} from '../../meego/meego-client'
import {
  MeegoAddCommentParams,
  MeegoListTodoParams,
  MeegoSignInAttemptParams,
  MeegoStartSignInParams,
  MeegoWorkItemParams
} from '../../../shared/rpc-contract/meego/meego-params'

// Same validation as the runtime RPC methods, so local and remote callers get one contract.
export function registerMeegoHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('meego:status', () => getMeegoStatus())
  ipc.handle('meego:startSignIn', (_event, args: unknown) => {
    const params = MeegoStartSignInParams.parse(args ?? {})
    return meegoResult(() => startMeegoSignIn(params.host ?? null))
  })
  ipc.handle('meego:pollSignIn', (_event, args: unknown) =>
    pollMeegoSignIn(MeegoSignInAttemptParams.parse(args).attemptId)
  )
  ipc.handle('meego:cancelSignIn', (_event, args: unknown) => {
    cancelMeegoSignIn(MeegoSignInAttemptParams.parse(args).attemptId)
  })
  ipc.handle('meego:disconnect', () => disconnectMeego())
  ipc.handle('meego:listTodo', (_event, args: unknown) => {
    const params = MeegoListTodoParams.parse(args)
    return meegoResult(() =>
      listMeegoTodo(params.action, params.page ?? 1, params.workItemType ?? null)
    )
  })
  ipc.handle('meego:workItem', (_event, args: unknown) => {
    const params = MeegoWorkItemParams.parse(args)
    return meegoResult(() => getMeegoWorkItem(params))
  })
  ipc.handle('meego:addComment', (_event, args: unknown) => {
    const params = MeegoAddCommentParams.parse(args)
    return meegoResult(() => addMeegoComment(params, params.content))
  })
}
