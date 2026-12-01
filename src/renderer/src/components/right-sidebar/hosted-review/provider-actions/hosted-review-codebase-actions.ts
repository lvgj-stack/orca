import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { codebaseApiFor } from '@/runtime/source-control/codebase/codebase-owner-api'

export type CodebaseHostedReviewAction = 'merge' | 'close' | 'reopen' | 'ready'

/** Runs where the repo's Codebase credential lives: this computer, or the server that owns the repo. */
export function runCodebaseHostedReviewAction(args: {
  repo: Repo
  mrNumber: number
  action: CodebaseHostedReviewAction
  /** Absent merges with the MR's own configured method. */
  method?: 'merge' | 'squash' | 'rebase'
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const repoOwnerExecutionHostId = getRepoExecutionHostId(args.repo)
  return codebaseApiFor({ repoOwnerExecutionHostId }).mrAction({
    repoPath: args.repo.path,
    repoId: args.repo.id,
    repoOwnerExecutionHostId,
    number: args.mrNumber,
    action: args.action,
    ...(args.method ? { method: args.method } : {})
  })
}
