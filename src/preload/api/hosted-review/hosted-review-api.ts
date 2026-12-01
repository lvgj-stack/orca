import type {
  BitbucketConnectArgs,
  BitbucketConnectResult,
  BitbucketConnectionStatus
} from '../../../shared/bitbucket/bitbucket-credentials'
import type { PRCheckRunDetails } from '../../../shared/github/checks/check-types'
import type {
  CodebaseMergeRequestCommentArgs,
  CodebaseMergeRequestDetails,
  CodebaseMergeRequestDetailsArgs
} from '../../../shared/codebase/codebase-merge-request-details'
import type {
  CodebaseConnectArgs,
  CodebaseConnectionStatus,
  CodebaseConnectResult
} from '../../../shared/codebase/codebase-credentials'
import type {
  CreateHostedReviewArgs,
  CreateHostedReviewResult,
  CreateStackedHostedReviewArgs,
  CreateStackedHostedReviewResult,
  HostedReviewCreationEligibility,
  HostedReviewCreationEligibilityArgs,
  HostedReviewForBranchArgs,
  HostedReviewForBranchReply,
  HostedReviewInfo
} from '../../../shared/source-control/hosted-review/hosted-review-contracts'

export type HostedReviewApi = {
  forBranch: {
    (
      args: HostedReviewForBranchArgs & { reportReadOutcome?: false }
    ): Promise<HostedReviewInfo | null>
    (args: HostedReviewForBranchArgs): Promise<HostedReviewForBranchReply>
  }
  getCreationEligibility: (
    args: HostedReviewCreationEligibilityArgs
  ) => Promise<HostedReviewCreationEligibility>
  create: (args: CreateHostedReviewArgs) => Promise<CreateHostedReviewResult>
  createStacked: (args: CreateStackedHostedReviewArgs) => Promise<CreateStackedHostedReviewResult>
}

export type BitbucketApi = {
  connect: (args: BitbucketConnectArgs) => Promise<BitbucketConnectResult>
  disconnect: () => Promise<void>
  status: () => Promise<BitbucketConnectionStatus>
}

export type CodebaseApi = {
  connect: (args: CodebaseConnectArgs) => Promise<CodebaseConnectResult>
  disconnect: () => Promise<void>
  status: () => Promise<CodebaseConnectionStatus>
  mrDetails: (args: CodebaseMergeRequestDetailsArgs) => Promise<CodebaseMergeRequestDetails | null>
  checkRunDetails: (
    args: Omit<CodebaseMergeRequestDetailsArgs, 'number'> & { checkRunId: number }
  ) => Promise<PRCheckRunDetails | null>
  mrAction: (
    args: CodebaseMergeRequestDetailsArgs & {
      action: 'merge' | 'close' | 'reopen' | 'ready'
      method?: 'merge' | 'squash' | 'rebase'
    }
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  mrComment: (
    args: CodebaseMergeRequestCommentArgs
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  updateMRTitle: (
    args: CodebaseMergeRequestDetailsArgs & { title: string }
  ) => Promise<{ ok: true } | { ok: false; error: string }>
}
