import { toast } from 'sonner'
import type { PRInfo } from '../../../../../../shared/github/pull-requests/pull-request-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { translate } from '@/i18n/i18n'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'
import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import { saveCodebaseReviewTitle } from '../review-data/codebase-review-client'

/** Renames the review on its forge; false (after a toast) keeps the title editor open. */
export async function saveChecksPanelReviewTitle(args: {
  repo: Repo
  worktree: Worktree | null | undefined
  review: HostedReviewInfo
  pr: PRInfo | null
  title: string
}): Promise<boolean> {
  const { repo, worktree, review, pr, title } = args
  if (review.provider === 'gitlab') {
    const selector = {
      repoPath: repo.path,
      repoId: repo.id,
      repoOwnerExecutionHostId: forgeOwnerHostIdForWorkspace(repo, worktree)
    }
    const result = await gitLabApiFor(selector).updateMR({
      ...selector,
      iid: review.number,
      projectRef: review.gitlabProject,
      updates: { title }
    })
    if (!result.ok) {
      toast.error(codeHostErrorText(result))
    }
    return result.ok
  }
  if (review.provider === 'codebase') {
    return saveCodebaseReviewTitle(repo, worktree, review.number, title)
  }
  const saved =
    pr !== null &&
    (await window.api.gh.updatePRTitle({
      repoPath: repo.path,
      repoId: repo.id,
      prNumber: pr.number,
      title,
      prRepo: pr.prRepo ?? null
    }))
  if (!saved) {
    toast.error(translate('taskProviders.linear.titleUpdateFailed', 'Failed to update title'))
  }
  return saved
}
