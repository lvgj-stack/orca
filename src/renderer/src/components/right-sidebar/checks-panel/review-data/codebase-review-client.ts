import { toast } from 'sonner'
import type { CodebaseMergeRequestDetails } from '../../../../../../shared/codebase/codebase-merge-request-details'
import type { PRCheckRunDetails } from '../../../../../../shared/github/checks/check-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { HostedReviewInfo as ChecksPanelReview } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import { codebaseApiFor } from '@/runtime/source-control/codebase/codebase-owner-api'

export function isCodebaseChecksPanelReview(
  review: ChecksPanelReview | null
): review is ChecksPanelReview & { provider: 'codebase' } {
  return review?.provider === 'codebase'
}

export function fetchCodebaseMRDetailsForChecks(args: {
  repoPath: string
  repoId?: string
  number: number
  repoOwnerExecutionHostId?: string
}): Promise<CodebaseMergeRequestDetails | null> {
  return codebaseApiFor(args).mrDetails({
    repoPath: args.repoPath,
    repoId: args.repoId,
    repoOwnerExecutionHostId: args.repoOwnerExecutionHostId,
    number: args.number
  })
}

export async function fetchCodebaseCheckRunDetailsForChecks(args: {
  repo: Repo
  worktree: Worktree | null | undefined
  checkRunId: number | undefined
}): Promise<PRCheckRunDetails | null> {
  if (!args.checkRunId) {
    return null
  }
  const repoOwnerExecutionHostId = forgeOwnerHostIdForWorkspace(args.repo, args.worktree)
  return codebaseApiFor({ repoOwnerExecutionHostId }).checkRunDetails({
    repoPath: args.repo.path,
    repoId: args.repo.id,
    repoOwnerExecutionHostId,
    checkRunId: args.checkRunId
  })
}

/** Failures surface as a toast like other forges; true once the title is saved. */
export async function saveCodebaseReviewTitle(
  repo: Repo,
  worktree: Worktree | null | undefined,
  number: number,
  title: string
): Promise<boolean> {
  const repoOwnerExecutionHostId = forgeOwnerHostIdForWorkspace(repo, worktree)
  const result = await codebaseApiFor({ repoOwnerExecutionHostId })
    .updateMRTitle({
      repoPath: repo.path,
      repoId: repo.id,
      repoOwnerExecutionHostId,
      number,
      title
    })
    .catch((error: unknown) => ({
      ok: false as const,
      error: error instanceof Error ? error.message : String(error)
    }))
  if (!result.ok) {
    toast.error(result.error)
  }
  return result.ok
}
