import type { CodebaseMergeRequestCommentArgs } from '../../shared/codebase/codebase-merge-request-details'
import {
  getHostedReviewLocalGitOptions,
  type HostedReviewExecutionOptions
} from '../source-control/hosted-review-git-options'
import { codebaseRequest } from './codebase-api-request'
import { getCodebaseRepository } from './codebase-repository'
import type { CodebaseMutationResult } from './merge-request-review-panel'
import { fetchMergeRequestByNumber } from './merge-request-reads'
import { getCodebaseRepoRef } from './repository-ref'

type CommentMutation = Pick<CodebaseMergeRequestCommentArgs, 'action' | 'body' | 'threadId'>

/** Posts a top-level MR comment or a thread reply, or flips a review thread's resolved state. */
export async function mutateCodebaseMergeRequestComment(
  repoPath: string,
  number: number,
  mutation: CommentMutation,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<CodebaseMutationResult> {
  const repo = await getCodebaseRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return { ok: false, error: 'This repository is not hosted on Codebase.' }
  }
  try {
    const repoId = (await getCodebaseRepository(repo)).id
    if (mutation.action === 'resolve' || mutation.action === 'unresolve') {
      await codebaseRequest(
        repo.webBaseUrl,
        'UpdateThread',
        {
          RepoId: repoId,
          Id: mutation.threadId,
          Status: mutation.action === 'resolve' ? 'resolved' : 'open'
        },
        { mutation: true }
      )
      return { ok: true }
    }
    const mergeRequest = await fetchMergeRequestByNumber(repo, number)
    if (!mergeRequest?.Id) {
      return { ok: false, error: `Codebase merge request ${number} was not found.` }
    }
    await codebaseRequest(
      repo.webBaseUrl,
      'CreateComment',
      {
        CommentableType: 'merge_request',
        CommentableId: mergeRequest.Id,
        RepoId: repoId,
        Content: mutation.body,
        ...(mutation.action === 'reply' ? { ThreadId: mutation.threadId } : {})
      },
      { mutation: true }
    )
    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Codebase could not update the comment.'
    }
  }
}
