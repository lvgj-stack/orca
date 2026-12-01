import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { RepoSelector } from './gitlab-params'

const MergeRequestNumber = () => z.number().int().positive()

// Remote callers may save a personal access token only: a token command would run on the host.
export const CodebaseConnectParams = lazyZodSchema(() =>
  z.object({
    authMode: z.literal('token'),
    token: z.string().min(1).max(4_096),
    hosts: z.string().min(1).max(4_096)
  })
)

export const CodebaseMergeRequestParams = lazyZodSchema(() =>
  RepoSelector.extend({ number: MergeRequestNumber() })
)

export const CodebaseCheckRunParams = lazyZodSchema(() =>
  RepoSelector.extend({ checkRunId: z.number().int().positive() })
)

export const CodebaseMergeRequestActionParams = lazyZodSchema(() =>
  RepoSelector.extend({
    number: MergeRequestNumber(),
    action: z.enum(['merge', 'close', 'reopen', 'ready']),
    method: z.enum(['merge', 'squash', 'rebase']).optional()
  })
)

export const CodebaseMergeRequestCommentParams = lazyZodSchema(() =>
  RepoSelector.extend({
    number: MergeRequestNumber(),
    action: z.enum(['add', 'reply', 'resolve', 'unresolve']),
    body: z.string().max(65_536).optional(),
    threadId: z.string().regex(/^\d+$/).optional()
  })
)

export const CodebaseMergeRequestTitleParams = lazyZodSchema(() =>
  RepoSelector.extend({ number: MergeRequestNumber(), title: z.string().min(1).max(1_024) })
)
