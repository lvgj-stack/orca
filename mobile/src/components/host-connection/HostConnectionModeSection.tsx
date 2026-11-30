import { useRef } from 'react'
import type { HostConnectionMode, HostProfile } from '../../host-catalog/host-profile'
import { updateHostConnectionMode } from '../../host-catalog/host-connection-mode-store'
import { ListRow } from '../list/ListGroup'
import { SettingsSection } from '../../settings/settings-screen-frame'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'

type Props = {
  host: HostProfile
  disabled: boolean
  /** Persisted; undefined means auto. */
  onSaved: (connectionMode: Exclude<HostConnectionMode, 'auto'> | undefined) => void
  onError: (message: string) => void
}

export function HostConnectionModeSection({ host, disabled, onSaved, onError }: Props) {
  const t = useMobileTranslation()
  const writing = useRef(false)
  const current = host.connectionMode ?? 'auto'

  const choose = async (mode: HostConnectionMode): Promise<void> => {
    if (writing.current || mode === current) {
      return
    }
    writing.current = true
    try {
      await updateHostConnectionMode(host.id, mode)
      onSaved(mode === 'auto' ? undefined : mode)
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : t('host.edit.couldNotSave', 'Couldn’t save this computer.')
      )
    } finally {
      writing.current = false
    }
  }

  const modes: readonly [HostConnectionMode, string][] = [
    ['auto', t('host.edit.connectionModeAuto', 'Auto')],
    ['direct', t('host.edit.connectionModeDirect', 'Address only')],
    ['relay', t('host.edit.connectionModeRelay', 'Relay only')]
  ]
  return (
    <SettingsSection
      title={t('host.edit.connectionMode', 'Connection')}
      radioGroup
      footer={
        host.relay
          ? t(
              'host.edit.connectionModeNote',
              'Auto tries the address first and falls back to Relay. Pin one to stop switching between them.'
            )
          : t(
              'host.edit.connectionModeNoRelay',
              'Relay becomes available after this computer connects once with Relay turned on.'
            )
      }
    >
      {modes.map(([mode, title]) => (
        <ListRow
          key={mode}
          title={title}
          selected={current === mode}
          disabled={disabled || (mode === 'relay' && !host.relay)}
          onPress={() => void choose(mode)}
        />
      ))}
    </SettingsSection>
  )
}
