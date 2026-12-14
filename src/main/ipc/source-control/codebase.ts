import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  connectCodebase,
  disconnectCodebase,
  getCodebaseConnectionStatus
} from '../../codebase/credential-connection'
import {
  getCodebaseCheckRunDetails,
  getCodebaseMergeRequestDetails,
  runCodebaseMergeRequestAction,
  updateCodebaseMergeRequestTitle,
  type CodebaseMergeMethodChoice,
  type CodebaseMergeRequestAction,
  type CodebaseMutationResult
} from '../../codebase/merge-request-review-panel'
import type { Store } from '../../persistence/loading-store/store'
import type {
  CodebaseMergeRequestCommentArgs,
  CodebaseMergeRequestDetails,
  CodebaseMergeRequestDetailsArgs
} from '../../../shared/codebase/codebase-merge-request-details'
import { mutateCodebaseMergeRequestComment } from '../../codebase/merge-request-comments'
import {
  assertRegisteredRepo,
  hostedReviewOptionArgs,
  repoConnectionId
} from './gitlab-repo-access'
import {
  codebaseConnectFailure,
  type CodebaseConnectArgs,
  type CodebaseConnectionStatus,
  type CodebaseConnectResult
} from '../../../shared/codebase/codebase-credentials'

// Pasted values larger than any real token, command or host list are mistakes, not credentials.
const MAX_FIELD_LENGTH = 4096

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length <= MAX_FIELD_LENGTH ? value : null
}

function normalizeConnectInput(value: unknown): CodebaseConnectArgs | null {
  if (!value || typeof value !== 'object' || !('authMode' in value)) {
    return null
  }
  const raw = value
  if (raw.authMode !== 'token' && raw.authMode !== 'command') {
    return null
  }
  return {
    authMode: raw.authMode,
    token: optionalString('token' in raw ? raw.token : undefined),
    command: optionalString('command' in raw ? raw.command : undefined),
    hosts: optionalString('hosts' in raw ? raw.hosts : undefined)
  }
}

const MERGE_REQUEST_ACTIONS = ['merge', 'close', 'reopen', 'ready'] as const
const COMMENT_ACTIONS = ['add', 'reply', 'resolve', 'unresolve'] as const
const MERGE_METHODS = ['merge', 'squash', 'rebase'] as const

// Desktop-only on purpose: a saved token command runs on this machine, so no remote RPC may set it.
export function registerCodebaseHandlers(store: Store, ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('codebase:connect', async (_event, args: unknown): Promise<CodebaseConnectResult> => {
    const input = normalizeConnectInput(args)
    return input ? connectCodebase(input) : codebaseConnectFailure('invalidInput')
  })

  ipc.handle('codebase:disconnect', async (): Promise<void> => {
    await disconnectCodebase()
  })

  // Repo selection reuses the hosted-review guard: only registered paths on their own host are read.
  ipc.handle(
    'codebase:mrDetails',
    async (
      _event,
      args: CodebaseMergeRequestDetailsArgs
    ): Promise<CodebaseMergeRequestDetails | null> => {
      if (!Number.isSafeInteger(args.number) || args.number <= 0) {
        return null
      }
      const repo = assertRegisteredRepo(args, store)
      return getCodebaseMergeRequestDetails(
        repo.path,
        args.number,
        repoConnectionId(repo),
        ...hostedReviewOptionArgs(store, repo)
      )
    }
  )

  ipc.handle(
    'codebase:updateMRTitle',
    async (
      _event,
      args: CodebaseMergeRequestDetailsArgs & { title: string }
    ): Promise<CodebaseMutationResult> => {
      const title = typeof args.title === 'string' ? args.title.trim() : ''
      if (!Number.isSafeInteger(args.number) || args.number <= 0 || !title) {
        return { ok: false, error: 'A merge request number and title are required.' }
      }
      const repo = assertRegisteredRepo(args, store)
      return updateCodebaseMergeRequestTitle(
        repo.path,
        args.number,
        title,
        repoConnectionId(repo),
        ...hostedReviewOptionArgs(store, repo)
      )
    }
  )

  ipc.handle(
    'codebase:mrAction',
    async (
      _event,
      args: CodebaseMergeRequestDetailsArgs & {
        action: CodebaseMergeRequestAction
        method?: CodebaseMergeMethodChoice
      }
    ): Promise<CodebaseMutationResult> => {
      const action = MERGE_REQUEST_ACTIONS.find((known) => known === args.action)
      if (!Number.isSafeInteger(args.number) || args.number <= 0 || !action) {
        return { ok: false, error: 'A merge request number and a supported action are required.' }
      }
      const repo = assertRegisteredRepo(args, store)
      const method = MERGE_METHODS.find((known) => known === args.method)
      return runCodebaseMergeRequestAction(
        repo.path,
        args.number,
        action,
        repoConnectionId(repo),
        hostedReviewOptionArgs(store, repo)[0] ?? {},
        method
      )
    }
  )

  ipc.handle(
    'codebase:checkRunDetails',
    async (
      _event,
      args: Omit<CodebaseMergeRequestDetailsArgs, 'number'> & { checkRunId: number }
    ) => {
      if (!Number.isSafeInteger(args.checkRunId) || args.checkRunId <= 0) {
        return null
      }
      const repo = assertRegisteredRepo(args, store)
      return getCodebaseCheckRunDetails(
        repo.path,
        args.checkRunId,
        repoConnectionId(repo),
        ...hostedReviewOptionArgs(store, repo)
      )
    }
  )

  ipc.handle(
    'codebase:mrComment',
    async (_event, args: CodebaseMergeRequestCommentArgs): Promise<CodebaseMutationResult> => {
      const needsThread = args.action !== 'add'
      const needsBody = args.action === 'add' || args.action === 'reply'
      const body = typeof args.body === 'string' ? args.body.trim() : ''
      const threadId = typeof args.threadId === 'string' ? args.threadId.trim() : ''
      if (
        !Number.isSafeInteger(args.number) ||
        args.number <= 0 ||
        !COMMENT_ACTIONS.some((known) => known === args.action) ||
        (needsBody && !body) ||
        (needsThread && !/^\d+$/.test(threadId))
      ) {
        return { ok: false, error: 'Invalid Codebase comment request.' }
      }
      const repo = assertRegisteredRepo(args, store)
      return mutateCodebaseMergeRequestComment(
        repo.path,
        args.number,
        { action: args.action, body, threadId },
        repoConnectionId(repo),
        ...hostedReviewOptionArgs(store, repo)
      )
    }
  )

  ipc.handle('codebase:status', async (): Promise<CodebaseConnectionStatus> =>
    getCodebaseConnectionStatus()
  )
}
