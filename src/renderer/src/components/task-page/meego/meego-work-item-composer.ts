import type { MeegoWorkItem } from '../../../../../shared/meego/meego-types'
import {
  buildMeegoWorkspaceSource,
  getMeegoWorkspaceSeed
} from '../../../../../shared/new-workspace/workspace-source'
import type { UISliceContextual } from '@/store/slices/ui/ui-slice-contract-contextual'

export function openMeegoWorkItemComposer(
  item: MeegoWorkItem,
  openModal: UISliceContextual['openModal']
): void {
  openModal('new-workspace-composer', {
    linkedWorkItem: buildMeegoWorkspaceSource(item),
    prefilledName: getMeegoWorkspaceSeed(item),
    telemetrySource: 'sidebar'
  })
}
