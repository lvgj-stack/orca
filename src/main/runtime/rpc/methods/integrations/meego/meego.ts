import { defineMethod } from '../../../core'
import { assertIntegrationCredentialCaller } from '../../../callers/integration-credential-caller'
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

const MEEGO_ACCESS_CHANGE_REFUSAL =
  "An agent's CLI cannot change this server's Meego sign-in over a pairing. Sign in from Orca on the server itself."

export const MEEGO_METHODS = [
  defineMethod({
    name: 'meego.status',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => (await client()).getMeegoStatus()
  }),
  defineMethod({
    name: 'meego.startSignIn',
    permission: 'accounts-admin',
    share: 'not-shared',
    params: MeegoStartSignInParams,
    handler: async (params, context) => {
      assertIntegrationCredentialCaller(context, MEEGO_ACCESS_CHANGE_REFUSAL)
      const meego = await client()
      return meego.meegoResult(() => meego.startMeegoSignIn(params.host ?? null))
    }
  }),
  defineMethod({
    name: 'meego.pollSignIn',
    permission: 'accounts-admin',
    share: 'not-shared',
    params: MeegoSignInAttemptParams,
    handler: async (params, context) => {
      assertIntegrationCredentialCaller(context, MEEGO_ACCESS_CHANGE_REFUSAL)
      return (await client()).pollMeegoSignIn(params.attemptId)
    }
  }),
  defineMethod({
    name: 'meego.cancelSignIn',
    permission: 'accounts-admin',
    share: 'not-shared',
    params: MeegoSignInAttemptParams,
    handler: async (params, context) => {
      assertIntegrationCredentialCaller(context, MEEGO_ACCESS_CHANGE_REFUSAL)
      ;(await client()).cancelMeegoSignIn(params.attemptId)
      return { ok: true as const }
    }
  }),
  defineMethod({
    name: 'meego.disconnect',
    permission: 'accounts-admin',
    share: 'not-shared',
    params: null,
    handler: async (_params, context) => {
      assertIntegrationCredentialCaller(context, MEEGO_ACCESS_CHANGE_REFUSAL)
      await (await client()).disconnectMeego()
      return { ok: true as const }
    }
  }),
  defineMethod({
    name: 'meego.listTodo',
    permission: 'workspace',
    share: 'not-shared',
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
    share: 'not-shared',
    params: MeegoWorkItemParams,
    handler: async (params) => {
      const meego = await client()
      return meego.meegoResult(() => meego.getMeegoWorkItem(params))
    }
  }),
  defineMethod({
    name: 'meego.addComment',
    permission: 'workspace',
    share: 'not-shared',
    params: MeegoAddCommentParams,
    handler: async (params) => {
      const meego = await client()
      return meego.meegoResult(() => meego.addMeegoComment(params, params.content))
    }
  })
]
