import type { MeegoWorkItem } from '../../../../../shared/meego/meego-types'
import { slugifyForWorkspaceName } from '../../../../../shared/workspace/naming/workspace-name'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'
import type { UISliceContextual } from '@/store/slices/ui/ui-slice-contract-contextual'

/** `meego-<id>-<ascii title words>`; non-Latin titles keep the id alone. */
export function getMeegoWorkspaceSeed(item: Pick<MeegoWorkItem, 'id' | 'name'>): string {
  return slugifyForWorkspaceName(`meego ${item.id} ${item.name}`)
}

export function openMeegoWorkItemComposer(
  item: MeegoWorkItem,
  openModal: UISliceContextual['openModal']
): void {
  const number = Number(item.id)
  const linkedWorkItem: LinkedWorkItemSummary = {
    type: 'issue',
    provider: 'meego',
    // Meego ids are well under 2^53; an unsafe one is dropped by attachment normalization.
    number: Number.isSafeInteger(number) ? number : 0,
    // The linked-item chip already prefixes the number.
    title: item.name,
    url: item.url
  }
  openModal('new-workspace-composer', {
    linkedWorkItem,
    prefilledName: getMeegoWorkspaceSeed(item),
    telemetrySource: 'sidebar'
  })
}
