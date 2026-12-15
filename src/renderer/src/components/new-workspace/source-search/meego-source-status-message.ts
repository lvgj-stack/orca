import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { MeegoSource } from './use-meego-source'

export function getMeegoSourceStatusMessage(source: MeegoSource, t: Translate = translate): string {
  if (source.loading) {
    return t(
      'auto.components.new.workspace.SmartWorkspaceNameField.loadingMeego',
      'Loading Meego work item…'
    )
  }
  switch (source.errorKind) {
    case 'disconnected':
      return t(
        'auto.components.new.workspace.SmartWorkspaceNameField.meegoDisconnected',
        'Connect Meego in Settings to link this work item'
      )
    case 'host-not-connected':
      return t(
        'auto.components.new.workspace.SmartWorkspaceNameField.meegoHostNotConnected',
        'This Meego site is not the one you connected'
      )
    case 'read-failed':
      return t(
        'auto.components.new.workspace.SmartWorkspaceNameField.meegoReadFailed',
        'Couldn’t load this Meego work item'
      )
    case null:
      return t(
        'auto.components.new.workspace.SmartWorkspaceNameField.meegoLoaded',
        'Meego work item loaded'
      )
  }
}
