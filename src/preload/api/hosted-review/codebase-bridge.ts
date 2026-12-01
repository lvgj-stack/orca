import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import type {
  CodebaseConnectArgs,
  CodebaseConnectionStatus,
  CodebaseConnectResult
} from '../../../shared/codebase/codebase-credentials'

export const codebaseApi = {
  connect: (args: CodebaseConnectArgs): Promise<CodebaseConnectResult> =>
    ipcRenderer.invoke('codebase:connect', args),
  disconnect: (): Promise<void> => ipcRenderer.invoke('codebase:disconnect'),
  status: (): Promise<CodebaseConnectionStatus> => ipcRenderer.invoke('codebase:status'),
  mrDetails: (args) => ipcRenderer.invoke('codebase:mrDetails', args),
  checkRunDetails: (args) => ipcRenderer.invoke('codebase:checkRunDetails', args),
  mrAction: (args) => ipcRenderer.invoke('codebase:mrAction', args),
  mrComment: (args) => ipcRenderer.invoke('codebase:mrComment', args),
  updateMRTitle: (args) => ipcRenderer.invoke('codebase:updateMRTitle', args)
} satisfies PreloadApi['codebase']
