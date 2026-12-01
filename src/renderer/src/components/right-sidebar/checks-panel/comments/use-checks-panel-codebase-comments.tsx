import { useCallback } from 'react'
import { toast } from 'sonner'
import type { CodebaseMergeRequestCommentArgs } from '../../../../../../shared/codebase/codebase-merge-request-details'
import type { PRComment } from '../../../../../../shared/github/comments/comment-types'
import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import { codebaseApiFor } from '@/runtime/source-control/codebase/codebase-owner-api'
import { translate } from '@/i18n/i18n'
import { errorMessage } from '../../../../../../shared/errors/error-message'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'
import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelPollingState } from '../refresh/use-checks-panel-polling'
import type { RightPanelCommentSubmitResult } from './right-panel-comment-composer'
import {
  markPRCommentThreadResolved,
  restorePRCommentThreadSnapshot
} from '@/lib/source-control/review/comments/pr-comment-thread-resolution'

type ChecksPanelCodebaseCommentsInput = Pick<
  ChecksPanelControllerState,
  'repo' | 'activeWorktree' | 'setComments'
> &
  Pick<ChecksPanelContextState, 'activeCodebaseReview'> &
  Pick<ChecksPanelPollingState, 'fetchCodebaseDetails'>

/** Codebase comment writes go through this computer's credential, then re-read the MR's threads. */
export function useChecksPanelCodebaseComments(model: ChecksPanelCodebaseCommentsInput) {
  const { activeCodebaseReview, activeWorktree, fetchCodebaseDetails, repo, setComments } = model

  const send = useCallback(
    async (
      mutation: Pick<CodebaseMergeRequestCommentArgs, 'action' | 'body' | 'threadId'>
    ): Promise<RightPanelCommentSubmitResult> => {
      if (!repo || !activeCodebaseReview) {
        return {
          ok: false,
          error: translate(
            'components.rightSidebar.checksPanel.codebaseCommentingUnavailable',
            'Commenting is unavailable for this merge request.'
          )
        }
      }
      let result: RightPanelCommentSubmitResult
      try {
        const repoOwnerExecutionHostId = forgeOwnerHostIdForWorkspace(repo, activeWorktree)
        result = await codebaseApiFor({ repoOwnerExecutionHostId }).mrComment({
          repoPath: repo.path,
          repoId: repo.id,
          repoOwnerExecutionHostId,
          number: activeCodebaseReview.number,
          ...mutation
        })
      } catch (error) {
        result = { ok: false, error: errorMessage(error) }
      }
      if (result.ok) {
        void fetchCodebaseDetails({ commitAsCurrent: false })
      }
      return result
    },
    [activeCodebaseReview, activeWorktree, fetchCodebaseDetails, repo]
  )

  const handleCodebaseAddComment = useCallback(
    async (body: string) => {
      const result = await send({ action: 'add', body })
      if (!result.ok) {
        toast.error(result.error)
      }
      return result
    },
    [send]
  )

  const handleCodebaseReply = useCallback(
    async (comment: PRComment, body: string) => {
      // Comments outside a review thread have no reply chain; post them as a new MR comment.
      const result = await send(
        comment.threadId
          ? { action: 'reply', body, threadId: comment.threadId }
          : { action: 'add', body }
      )
      if (!result.ok) {
        toast.error(result.error)
      }
      return result
    },
    [send]
  )

  const handleCodebaseResolve = useCallback(
    async (threadId: string, resolve: boolean): Promise<boolean> => {
      let previous: PRComment[] = []
      setComments((prev) => {
        previous = prev.filter((comment) => comment.threadId === threadId)
        return markPRCommentThreadResolved(prev, threadId, resolve)
      })
      const result = await send({ action: resolve ? 'resolve' : 'unresolve', threadId })
      if (!result.ok) {
        if (previous.length > 0) {
          setComments((prev) => restorePRCommentThreadSnapshot(prev, previous))
        }
        toast.error(result.error)
      }
      return result.ok
    },
    [send, setComments]
  )

  return { handleCodebaseAddComment, handleCodebaseReply, handleCodebaseResolve }
}

export type ChecksPanelCodebaseCommentsState = ReturnType<typeof useChecksPanelCodebaseComments>
