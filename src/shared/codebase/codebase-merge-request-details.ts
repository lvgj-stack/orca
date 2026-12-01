import type { PRCheckDetail } from '../github/checks/check-types'
import type { PRComment } from '../github/comments/comment-types'

export type CodebaseMergeRequestDetails = {
  checks: PRCheckDetail[]
  comments: PRComment[]
  /** False when only the threads read failed, so the panel keeps checks and flags comments. */
  commentsAvailable: boolean
}

export type CodebaseMergeRequestDetailsArgs = {
  repoPath: string
  repoId?: string | null
  repoOwnerExecutionHostId?: string
  number: number
}

export type CodebaseMergeRequestCommentArgs = CodebaseMergeRequestDetailsArgs & {
  action: 'add' | 'reply' | 'resolve' | 'unresolve'
  /** Markdown body for add/reply. */
  body?: string
  /** Codebase thread id for reply/resolve/unresolve. */
  threadId?: string
}
