import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'

export const meegoApi = {
  status: () => ipcRenderer.invoke('meego:status'),
  startSignIn: (args) => ipcRenderer.invoke('meego:startSignIn', args),
  pollSignIn: (args) => ipcRenderer.invoke('meego:pollSignIn', args),
  cancelSignIn: (args) => ipcRenderer.invoke('meego:cancelSignIn', args),
  disconnect: () => ipcRenderer.invoke('meego:disconnect'),
  listTodo: (args) => ipcRenderer.invoke('meego:listTodo', args),
  workItem: (args) => ipcRenderer.invoke('meego:workItem', args),
  addComment: (args) => ipcRenderer.invoke('meego:addComment', args)
} satisfies PreloadApi['meego']
