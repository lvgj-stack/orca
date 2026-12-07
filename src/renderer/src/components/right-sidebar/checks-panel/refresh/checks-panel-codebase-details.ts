import type { RefObject } from 'react'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import {
  nextChecksPollBackoffMs,
  type ChecksDetailPollingPolicy
} from '../../../../../../shared/github/checks/checks-detail-polling-policy'
import type { CodebaseMergeRequestDetails } from '../../../../../../shared/codebase/codebase-merge-request-details'
import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import { translate } from '@/i18n/i18n'
import { checksPanelHostedReviewAsyncResultKey } from './checks-panel-async-result-key'
import { fetchCodebaseMRDetailsForChecks } from '../review-data/codebase-review-client'
import { checksPanelLoadErrorMessage } from '../review-data/checks-panel-forge-owner'
import type { ChecksPanelPollingInput } from './use-checks-panel-polling'

export type CodebaseDetailsReadOptions = {
  numberOverride?: number | null
  headShaOverride?: string | null
  commitAsCurrent?: boolean
  isRequestCurrent?: () => boolean
}

async function readDetails(
  model: ChecksPanelPollingInput,
  number: number
): Promise<{ details: CodebaseMergeRequestDetails | null; error: unknown }> {
  const { repo, activeWorktree } = model
  if (!repo) {
    return { details: null, error: null }
  }
  try {
    const details = await fetchCodebaseMRDetailsForChecks({
      repoPath: repo.path,
      repoId: repo.id,
      number,
      repoOwnerExecutionHostId: forgeOwnerHostIdForWorkspace(repo, activeWorktree)
    })
    return { details, error: null }
  } catch (error) {
    return { details: null, error }
  }
}

/** One Codebase details read for the selected review; stale answers never land on a newer review. */
export async function readCodebaseDetailsIntoPanel(
  model: ChecksPanelPollingInput,
  policy: ChecksDetailPollingPolicy,
  loadingGenerationRef: RefObject<number>,
  options: CodebaseDetailsReadOptions
): Promise<void> {
  const { activeCodebaseReview, repo, branch, hostedReviewCacheKey, isCurrentAsyncResult } = model
  const targetNumber = options.numberOverride ?? activeCodebaseReview?.number ?? null
  const targetHeadSha =
    options.headShaOverride === undefined
      ? (activeCodebaseReview?.headSha ?? null)
      : options.headShaOverride
  if (!repo || !targetNumber) {
    return
  }
  const requestKey = checksPanelHostedReviewAsyncResultKey(
    hostedReviewCacheKey,
    branch,
    'codebase',
    targetNumber,
    null,
    targetHeadSha
  )
  const isCurrent = (): boolean =>
    options.isRequestCurrent?.() !== false && isCurrentAsyncResult(requestKey)
  if (options.isRequestCurrent?.() === false || (!options.commitAsCurrent && !isCurrent())) {
    return
  }
  if (options.commitAsCurrent) {
    model.asyncResultKeyRef.current = requestKey
  }
  const loadingGeneration = loadingGenerationRef.current + 1
  loadingGenerationRef.current = loadingGeneration
  model.setChecksLoading(true)
  model.setCommentsLoading(true)
  const { details, error } = await readDetails(model, targetNumber)
  if (loadingGenerationRef.current === loadingGeneration && isCurrentAsyncResult(requestKey)) {
    model.setChecksLoading(false)
    model.setCommentsLoading(false)
  }
  if (!isCurrent()) {
    return
  }
  if (!details) {
    console.warn('Failed to fetch Codebase MR details:', error)
    const message = checksPanelLoadErrorMessage(
      error ?? new Error('Codebase MR details are unavailable'),
      getRepoExecutionHostId(repo)
    )
    model.setChecksError(message)
    model.setCommentsError(message)
    policy.fail()
    model.pollIntervalRef.current = nextChecksPollBackoffMs(model.pollIntervalRef.current, 'failed')
    return
  }
  model.setChecks(details.checks, null)
  if (details.commentsAvailable) {
    model.setComments(details.comments)
  } else {
    model.setCommentsError(
      translate(
        'components.rightSidebar.checksPanel.codebaseCommentsUnavailable',
        'Could not load Codebase comments.'
      )
    )
  }
  const signature = policy.accept(details.checks, null)
  model.pollIntervalRef.current = nextChecksPollBackoffMs(
    model.pollIntervalRef.current,
    signature === model.prevChecksRef.current ? 'unchanged' : 'changed'
  )
  model.prevChecksRef.current = signature
}
