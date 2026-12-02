/** Meego (Feishu Project / Meegle) work items, read through the vendor's MCP server. */

export const MEEGO_DEFAULT_HOST = 'project.feishu.cn'

/** Public hosts offered as presets; self-hosted tenants type their own domain. */
export const MEEGO_HOST_PRESETS = [
  { host: 'project.feishu.cn', label: 'Feishu Project' },
  { host: 'meegle.com', label: 'Meegle' }
] as const

export type MeegoConnectionStatus = {
  connected: boolean
  host: string | null
  accountName: string | null
  /** Set when a saved sign-in can no longer be used (refresh refused, keychain denied). */
  error: string | null
}

export type MeegoSignInChallenge = {
  attemptId: string
  host: string
  userCode: string
  verificationUrl: string
  expiresAt: number
}

export type MeegoSignInResult =
  | { status: 'connected'; connection: MeegoConnectionStatus }
  | { status: 'pending' }
  | { status: 'expired' }
  | { status: 'denied' }
  | { status: 'error'; message: string }

export const MEEGO_TODO_ACTIONS = ['todo', 'overdue', 'this_week', 'done'] as const
export type MeegoTodoAction = (typeof MEEGO_TODO_ACTIONS)[number]

/** Meego's system work item types: story (需求) and issue (缺陷). */
export const MEEGO_TYPE_FILTERS = ['story', 'issue'] as const
export type MeegoTypeFilter = (typeof MEEGO_TYPE_FILTERS)[number]

/** Tasks page views: to-do lists, plus the to-do list narrowed to one work item type. */
export const MEEGO_TASK_VIEWS = ['todo', 'story', 'issue', 'overdue', 'this_week', 'done'] as const
export type MeegoTaskView = (typeof MEEGO_TASK_VIEWS)[number]

export function meegoTaskViewQuery(view: MeegoTaskView): {
  action: MeegoTodoAction
  workItemType: MeegoTypeFilter | null
} {
  return view === 'story' || view === 'issue'
    ? { action: 'todo', workItemType: view }
    : { action: view, workItemType: null }
}

export type MeegoWorkItem = {
  /** Numeric work item id, kept as a string to avoid precision loss. */
  id: string
  name: string
  projectKey: string | null
  projectName: string | null
  workItemTypeKey: string | null
  workItemTypeName: string | null
  status: string | null
  /** The node or state the current user acts on, when the item is a to-do. */
  currentNode: string | null
  url: string
  updatedAt: number | null
}

export type MeegoTodoPage = {
  items: MeegoWorkItem[]
  page: number
  hasMore: boolean
}

export type MeegoWorkItemComment = {
  id: string
  author: string | null
  content: string
  createdAt: number | null
}

export type MeegoWorkItemDetail = MeegoWorkItem & {
  description: string | null
  owners: string[]
  comments: MeegoWorkItemComment[]
}

export type MeegoWorkItemRef = {
  projectKey: string
  workItemId: string
  workItemTypeKey?: string | null
}

/** Reads and writes answer with an envelope so the UI shows the reason, not an IPC wrapper. */
export type MeegoResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; authExpired?: boolean }
