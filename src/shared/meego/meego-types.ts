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
