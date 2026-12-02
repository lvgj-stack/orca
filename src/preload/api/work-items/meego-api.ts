import type {
  MeegoConnectionStatus,
  MeegoResult,
  MeegoSignInChallenge,
  MeegoSignInResult,
  MeegoTodoAction,
  MeegoTodoPage,
  MeegoTypeFilter,
  MeegoWorkItemDetail,
  MeegoWorkItemRef
} from '../../../shared/meego/meego-types'

export type MeegoApi = {
  status: () => Promise<MeegoConnectionStatus>
  startSignIn: (args: { host: string | null }) => Promise<MeegoResult<MeegoSignInChallenge>>
  pollSignIn: (args: { attemptId: string }) => Promise<MeegoSignInResult>
  cancelSignIn: (args: { attemptId: string }) => Promise<void>
  disconnect: () => Promise<void>
  listTodo: (args: {
    action: MeegoTodoAction
    page?: number
    workItemType?: MeegoTypeFilter | null
  }) => Promise<MeegoResult<MeegoTodoPage>>
  workItem: (args: MeegoWorkItemRef) => Promise<MeegoResult<MeegoWorkItemDetail>>
  addComment: (args: MeegoWorkItemRef & { content: string }) => Promise<MeegoResult<void>>
}
