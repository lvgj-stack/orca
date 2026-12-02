import type { MeegoConnectionStatus, MeegoWorkItem } from '../../../../../shared/meego/meego-types'

// Dev-only stand-in for the Meego bridge, shared by the Meego component fixtures.
export const FIXTURE_MEEGO_ITEMS: MeegoWorkItem[] = [
  {
    id: '6512340001',
    name: 'Support device-code login for the CLI',
    projectKey: '64f0c0ffee0000000000aaaa',
    projectName: 'Demo Space',
    workItemTypeKey: 'story',
    workItemTypeName: 'Story',
    status: 'In progress',
    currentNode: 'Development',
    url: 'https://project.feishu.cn/demo/story/detail/6512340001',
    updatedAt: Date.now() - 2 * 60 * 60 * 1000
  },
  {
    id: '6512340002',
    name: '修复看板拖拽后排序丢失',
    projectKey: '64f0c0ffee0000000000aaaa',
    projectName: 'Demo Space',
    workItemTypeKey: 'issue',
    workItemTypeName: 'Bug',
    status: 'Open',
    currentNode: null,
    url: 'https://project.feishu.cn/demo/issue/detail/6512340002',
    updatedAt: Date.now() - 26 * 60 * 60 * 1000
  }
]

export function installFixtureMeegoApi(status: Partial<MeegoConnectionStatus>): void {
  const connection: MeegoConnectionStatus = {
    connected: false,
    host: null,
    accountName: null,
    error: null,
    ...status
  }
  window.api.shell.openUrl = async () => {}
  window.api.meego = {
    status: async () => connection,
    startSignIn: async ({ host }) => ({
      ok: true,
      data: {
        attemptId: '00000000-0000-4000-8000-000000000000',
        host: host ?? 'project.feishu.cn',
        userCode: 'BRTRW-H5FLS',
        verificationUrl: 'https://project.feishu.cn/b/auth/mcp?mode=device',
        expiresAt: Date.now() + 600_000
      }
    }),
    pollSignIn: async () => ({ status: 'pending' }),
    cancelSignIn: async () => {},
    disconnect: async () => {},
    listTodo: async () => ({
      ok: true,
      data: { items: FIXTURE_MEEGO_ITEMS, page: 1, hasMore: false }
    }),
    workItem: async (ref) => {
      const item = FIXTURE_MEEGO_ITEMS.find((entry) => entry.id === ref.workItemId)
      return item
        ? {
            ok: true,
            data: {
              ...item,
              description:
                'Let users sign in from a terminal without a browser redirect.\nAcceptance: works over SSH.',
              owners: ['Alex Chen'],
              comments: [
                {
                  id: 'c1',
                  author: 'Sam Lee',
                  content: 'Device code works on our tenant.',
                  createdAt: Date.now() - 60 * 60 * 1000
                }
              ]
            }
          }
        : { ok: false, error: 'Not found' }
    },
    addComment: async () => ({ ok: true, data: undefined })
  }
}
