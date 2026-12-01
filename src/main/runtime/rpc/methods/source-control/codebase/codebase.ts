import { defineMethod } from '../../../core'
import {
  CodebaseCheckRunParams,
  CodebaseConnectParams,
  CodebaseMergeRequestActionParams,
  CodebaseMergeRequestCommentParams,
  CodebaseMergeRequestParams,
  CodebaseMergeRequestTitleParams
} from '../../../../../../shared/rpc-contract/source-control/codebase-params'
import {
  connectCodebase,
  disconnectCodebase,
  getCodebaseConnectionStatus
} from '../../../../../codebase/credential-connection'

// Why on the host: the repo's Codebase calls run where its credential and Git checkout live.
async function panel() {
  return import('../../../../../codebase/merge-request-review-panel')
}

export const CODEBASE_METHODS = [
  defineMethod({
    name: 'codebase.status',
    permission: 'workspace',
    params: null,
    // Metadata only: status never decrypts the token or runs the token command.
    handler: async () => getCodebaseConnectionStatus()
  }),
  defineMethod({
    name: 'codebase.connect',
    permission: 'accounts-admin',
    params: CodebaseConnectParams,
    handler: async (params) => connectCodebase(params)
  }),
  defineMethod({
    name: 'codebase.disconnect',
    permission: 'accounts-admin',
    params: null,
    handler: async () => {
      await disconnectCodebase()
      return { ok: true as const }
    }
  }),
  defineMethod({
    name: 'codebase.mrDetails',
    permission: 'workspace',
    params: CodebaseMergeRequestParams,
    handler: async (params, { runtime }) => {
      const repo = await runtime.resolveForgeRepoExecution(params.repo)
      return (await panel()).getCodebaseMergeRequestDetails(
        repo.path,
        params.number,
        repo.routingConnectionId,
        repo.options
      )
    }
  }),
  defineMethod({
    name: 'codebase.checkRunDetails',
    permission: 'workspace',
    params: CodebaseCheckRunParams,
    handler: async (params, { runtime }) => {
      const repo = await runtime.resolveForgeRepoExecution(params.repo)
      return (await panel()).getCodebaseCheckRunDetails(
        repo.path,
        params.checkRunId,
        repo.routingConnectionId,
        repo.options
      )
    }
  }),
  defineMethod({
    name: 'codebase.mrAction',
    permission: 'workspace',
    params: CodebaseMergeRequestActionParams,
    handler: async (params, { runtime }) => {
      const repo = await runtime.resolveForgeRepoExecution(params.repo)
      return (await panel()).runCodebaseMergeRequestAction(
        repo.path,
        params.number,
        params.action,
        repo.routingConnectionId,
        repo.options,
        params.method
      )
    }
  }),
  defineMethod({
    name: 'codebase.mrComment',
    permission: 'workspace',
    params: CodebaseMergeRequestCommentParams,
    handler: async (params, { runtime }) => {
      const repo = await runtime.resolveForgeRepoExecution(params.repo)
      const { mutateCodebaseMergeRequestComment } =
        await import('../../../../../codebase/merge-request-comments')
      return mutateCodebaseMergeRequestComment(
        repo.path,
        params.number,
        { action: params.action, body: params.body?.trim(), threadId: params.threadId },
        repo.routingConnectionId,
        repo.options
      )
    }
  }),
  defineMethod({
    name: 'codebase.updateMRTitle',
    permission: 'workspace',
    params: CodebaseMergeRequestTitleParams,
    handler: async (params, { runtime }) => {
      const repo = await runtime.resolveForgeRepoExecution(params.repo)
      return (await panel()).updateCodebaseMergeRequestTitle(
        repo.path,
        params.number,
        params.title.trim(),
        repo.routingConnectionId,
        repo.options
      )
    }
  })
]
