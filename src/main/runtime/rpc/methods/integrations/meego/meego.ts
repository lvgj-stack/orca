import { defineMethod } from '../../../core'
import {
  MeegoAddCommentParams,
  MeegoListTodoParams,
  MeegoSignInAttemptParams,
  MeegoStartSignInParams,
  MeegoWorkItemParams
} from '../../../../../../shared/rpc-contract/meego/meego-params'

// Why on the host: the Meego sign-in is saved where the runtime that serves the Tasks page runs.
async function client() {
  return import('../../../../../meego/meego-client')
}

export const MEEGO_METHODS = [
  defineMethod({
    name: 'meego.status',
    permission: 'workspace',
    params: null,
    handler: async () => (await client()).getMeegoStatus()
  }),
  defineMethod({
    name: 'meego.startSignIn',
    permission: 'accounts-admin',
    params: MeegoStartSignInParams,
    handler: async (params) => {
      const meego = await client()
      return meego.meegoResult(() => meego.startMeegoSignIn(params.host ?? null))
    }
  }),
  defineMethod({
    name: 'meego.pollSignIn',
    permission: 'accounts-admin',
    params: MeegoSignInAttemptParams,
    handler: async (params) => (await client()).pollMeegoSignIn(params.attemptId)
  }),
  defineMethod({
    name: 'meego.cancelSignIn',
    permission: 'accounts-admin',
    params: MeegoSignInAttemptParams,
    handler: async (params) => {
      ;(await client()).cancelMeegoSignIn(params.attemptId)
      return { ok: true as const }
    }
  }),
  defineMethod({
    name: 'meego.disconnect',
    permission: 'accounts-admin',
    params: null,
    handler: async () => {
      await (await client()).disconnectMeego()
      return { ok: true as const }
    }
  }),
  defineMethod({
    name: 'meego.listTodo',
    permission: 'workspace',
    params: MeegoListTodoParams,
    handler: async (params) => {
      const meego = await client()
      return meego.meegoResult(() =>
        meego.listMeegoTodo(params.action, params.page ?? 1, params.workItemType ?? null)
      )
    }
  }),
  defineMethod({
    name: 'meego.workItem',
    permission: 'workspace',
    params: MeegoWorkItemParams,
    handler: async (params) => {
      const meego = await client()
      return meego.meegoResult(() => meego.getMeegoWorkItem(params))
    }
  }),
  defineMethod({
    name: 'meego.addComment',
    permission: 'workspace',
    params: MeegoAddCommentParams,
    handler: async (params) => {
      const meego = await client()
      return meego.meegoResult(() => meego.addMeegoComment(params, params.content))
    }
  })
]
