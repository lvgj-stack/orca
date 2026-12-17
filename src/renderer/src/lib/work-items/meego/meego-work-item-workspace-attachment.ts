import { isPublicMeegoHost, normalizeMeegoHost } from '../../../../../shared/meego/meego-links'
import { getWorkspaceAttachments } from '../../../../../shared/workspace-attachments/workspace-attachments'
import { isWorktreeRetiredByRemoval } from '../../../../../shared/worktree/removal/removal-visibility'
import type { Worktree } from '../../../../../shared/worktree/types'

export function meegoWorkItemAttachmentKey(
  id: string | number,
  url: string | null | undefined
): string {
  const host = normalizeMeegoHost(url)
  const number = Number(id)
  if (!host || !Number.isSafeInteger(number) || number <= 0) {
    return ''
  }
  const tenant = host.startsWith('www.') && isPublicMeegoHost(host.slice(4)) ? host.slice(4) : host
  // Meego links can use either the project key or its URL name for the same item.
  return `${tenant}/${number}`
}

export function buildMeegoWorkItemAttachmentIndex(
  workspaces: readonly Worktree[]
): ReadonlyMap<string, readonly Worktree[]> {
  const index = new Map<string, Worktree[]>()
  for (const workspace of workspaces) {
    if (workspace.isArchived || isWorktreeRetiredByRemoval(workspace)) {
      continue
    }
    const keys = new Set(
      getWorkspaceAttachments(workspace)
        .filter((item) => item.provider === 'meego')
        .map((item) => {
          const identity = item.taskSourceContext?.providerIdentity
          return meegoWorkItemAttachmentKey(
            item.number,
            item.url ?? (identity?.provider === 'meego' ? identity.host : null)
          )
        })
    )
    for (const key of keys) {
      if (!key) {
        continue
      }
      const bucket = index.get(key)
      if (bucket) {
        bucket.push(workspace)
      } else {
        index.set(key, [workspace])
      }
    }
  }
  return index
}
