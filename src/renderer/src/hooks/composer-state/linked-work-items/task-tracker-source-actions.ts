import { useCallback } from 'react'
import type { JiraIssue } from '../../../../../shared/jira/jira-types'
import type { MeegoWorkItem } from '../../../../../shared/meego/meego-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import {
  buildJiraWorkspaceSource,
  buildMeegoWorkspaceSource,
  getMeegoWorkspaceSeed,
  shouldApplyWorkspaceSourceAutoName
} from '../../../../../shared/new-workspace/workspace-source'
import {
  getLinkedWorkItemSuggestedName,
  getLinkedWorkItemWorkspaceName
} from '../../../../../shared/workspace/naming/workspace-name'
import { getJiraIssueKeyCasingSeedOptions } from '@/lib/work-items/jira/jira-issue-key-casing'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'
import type { IssueSourceActionsInput } from './issue-source-actions'

/** Smart-field picks from account-backed task trackers (Jira, Meego). */
export function useTaskTrackerSourceActions(input: IssueSourceActionsInput) {
  const {
    baseBranchNamesWorkspace,
    branchAutoNameRef,
    lastAutoNameRef,
    linkedWorkItem,
    name,
    setBaseBranch,
    setBranchNameOverride,
    setBranchNameOverridePreservesNameEdits,
    setCompareBaseRef,
    setForkPushWarning,
    setLinkedGitLabIssue,
    setLinkedGitLabMR,
    setLinkedIssue,
    setLinkedPR,
    setLinkedTaskSourceContext,
    setLinkedWorkItem,
    setName,
    setPushTarget,
    smartSourceSelectionRef
  } = input

  // Why: account-backed trackers do not name a branch or base ref, so they reset both.
  const selectTaskTrackerItem = useCallback(
    (
      linkedItem: LinkedWorkItemSummary,
      sourceContext: TaskSourceContext | null,
      suggestedName: string
    ): void => {
      smartSourceSelectionRef.current = null
      setLinkedIssue('')
      setLinkedPR(null)
      setLinkedGitLabIssue(null)
      setLinkedGitLabMR(null)
      if (baseBranchNamesWorkspace) {
        setBaseBranch(undefined)
      }
      setCompareBaseRef(undefined)
      setPushTarget(undefined)
      setBranchNameOverride(undefined)
      setBranchNameOverridePreservesNameEdits(false)
      setForkPushWarning(null)
      branchAutoNameRef.current = ''
      setLinkedWorkItem(linkedItem)
      setLinkedTaskSourceContext(sourceContext)
      // Why: the lookup is async, so a name the user typed while it resolved must survive.
      if (
        suggestedName &&
        shouldApplyWorkspaceSourceAutoName({
          currentName: name,
          lastAutoName: lastAutoNameRef.current,
          lookupTextIsQuery: !linkedWorkItem
        })
      ) {
        setName(suggestedName)
        lastAutoNameRef.current = suggestedName
      }
    },
    [
      name,
      linkedWorkItem,
      baseBranchNamesWorkspace,
      branchAutoNameRef,
      lastAutoNameRef,
      setBaseBranch,
      setBranchNameOverride,
      setBranchNameOverridePreservesNameEdits,
      setCompareBaseRef,
      setForkPushWarning,
      setLinkedGitLabIssue,
      setLinkedGitLabMR,
      setLinkedIssue,
      setLinkedPR,
      setLinkedTaskSourceContext,
      setLinkedWorkItem,
      setName,
      setPushTarget,
      smartSourceSelectionRef
    ]
  )

  const handleSmartJiraIssueSelect = useCallback(
    (issue: JiraIssue, sourceContext: TaskSourceContext): void => {
      const linkedItem: LinkedWorkItemSummary = buildJiraWorkspaceSource(issue)
      selectTaskTrackerItem(
        linkedItem,
        sourceContext,
        getLinkedWorkItemWorkspaceName(linkedItem, getJiraIssueKeyCasingSeedOptions())?.seedName ??
          getLinkedWorkItemSuggestedName(linkedItem)
      )
    },
    [selectTaskTrackerItem]
  )

  const handleSmartMeegoItemSelect = useCallback(
    (item: MeegoWorkItem): void => {
      selectTaskTrackerItem(buildMeegoWorkspaceSource(item), null, getMeegoWorkspaceSeed(item))
    },
    [selectTaskTrackerItem]
  )

  return { handleSmartJiraIssueSelect, handleSmartMeegoItemSelect }
}
