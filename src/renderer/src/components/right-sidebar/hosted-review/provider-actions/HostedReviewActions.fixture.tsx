import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { makeRepo, makeWorktree } from '../../../worktree-jump/worktree-jump-palette-test-fixtures'
import { ConfirmationDialogProvider } from '../../../dismiss/confirmation/confirmation-dialog'
import HostedReviewActions from './HostedReviewActions'
import type { HostedReviewActionInfo } from './use-hosted-review-actions'

function codebaseFixture(review: Partial<HostedReviewActionInfo>) {
  return defineFixture({
    width: 360,
    render: () => (
      <ConfirmationDialogProvider>
        <div className="bg-background p-3">
          <HostedReviewActions
            review={{
              provider: 'codebase',
              number: 1312,
              state: 'open',
              status: 'success',
              mergeable: 'MERGEABLE',
              ...review
            }}
            repo={makeRepo()}
            worktree={makeWorktree('wt-1', 'feature')}
            onRefreshReview={async () => {}}
          />
        </div>
      </ConfirmationDialogProvider>
    )
  })
}

export const codebaseMergeable = codebaseFixture({ mergeStateStatus: 'mergeable' })
export const codebaseReviewRequired = codebaseFixture({ mergeStateStatus: 'review_not_passed' })
export const codebaseDraft = codebaseFixture({ state: 'draft', mergeStateStatus: 'draft' })
