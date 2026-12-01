import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

type CodebaseMergeStateReview = Pick<HostedReviewInfo, 'state' | 'mergeable' | 'mergeStateStatus'>

/** Codebase decides mergeability server-side; mergeStateStatus is 'mergeable' or its first blocking reason. */
export function presentCodebaseMRMergeState(
  review: CodebaseMergeStateReview,
  t: Translate = translate
): { label: string; tooltip: string; directMergeAvailable: boolean } {
  const reason = review.mergeStateStatus?.toLowerCase() ?? null
  if (review.state === 'open' && reason === 'mergeable') {
    return {
      label: t('components.rightSidebar.codebaseMerge.mergeable', 'Merge'),
      tooltip: t(
        'components.rightSidebar.codebaseMerge.mergeableTooltip',
        'Codebase says this MR can merge'
      ),
      directMergeAvailable: true
    }
  }
  if (review.mergeable === 'CONFLICTING' || reason?.includes('conflict')) {
    return {
      label: t('components.rightSidebar.codebaseMerge.conflicts', 'Conflicts'),
      tooltip: t(
        'components.rightSidebar.codebaseMerge.conflictsTooltip',
        'Codebase reports merge conflicts'
      ),
      directMergeAvailable: false
    }
  }
  switch (reason) {
    case 'draft':
      return {
        label: t('components.rightSidebar.codebaseMerge.draft', 'Draft'),
        tooltip: t(
          'components.rightSidebar.codebaseMerge.draftTooltip',
          'This merge request is still a draft'
        ),
        directMergeAvailable: false
      }
    case 'checks_failed':
      return {
        label: t('components.rightSidebar.codebaseMerge.checksFailed', 'Checks failed'),
        tooltip: t(
          'components.rightSidebar.codebaseMerge.checksFailedTooltip',
          'Codebase requires the failing checks to pass before this MR can merge'
        ),
        directMergeAvailable: false
      }
    case 'checks_pending':
    case 'checks_running':
      return {
        label: t('components.rightSidebar.codebaseMerge.checksRunning', 'Checks running'),
        tooltip: t(
          'components.rightSidebar.codebaseMerge.checksRunningTooltip',
          'Codebase is waiting for checks to finish before this MR can merge'
        ),
        directMergeAvailable: false
      }
    case 'review_not_passed':
      return {
        label: t('components.rightSidebar.codebaseMerge.reviewRequired', 'Review required'),
        tooltip: t(
          'components.rightSidebar.codebaseMerge.reviewRequiredTooltip',
          'Codebase requires the review rules to pass before this MR can merge'
        ),
        directMergeAvailable: false
      }
    case 'merge_queue_required':
      return {
        label: t('components.rightSidebar.codebaseMerge.mergeQueue', 'Merge queue required'),
        tooltip: t(
          'components.rightSidebar.codebaseMerge.mergeQueueTooltip',
          'This repository merges through the Codebase merge queue; open the MR on Codebase to enqueue it'
        ),
        directMergeAvailable: false
      }
    case null:
      return {
        label: t('components.rightSidebar.codebaseMerge.checking', 'Checking'),
        tooltip: t(
          'components.rightSidebar.codebaseMerge.checkingTooltip',
          'Codebase has not reported whether this MR can merge'
        ),
        directMergeAvailable: false
      }
    default:
      return {
        label: t('components.rightSidebar.codebaseMerge.blocked', 'Blocked'),
        tooltip: t(
          'components.rightSidebar.codebaseMerge.blockedTooltip',
          'Codebase reports this merge request is blocked ({{value0}})',
          { value0: reason }
        ),
        directMergeAvailable: false
      }
  }
}
