import { useState } from 'react'
import { LoaderCircle, Unlink } from 'lucide-react'
import { MeegoIcon } from '@/components/icons/MeegoIcon'
import { Button } from '@/components/ui/button'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { hasRemoteProviderRuntime } from '@/runtime/hosts/observations/provider-runtime-context'
import { defaultScopeSource } from '@/runtime/hosts/selection/default-creation-host'
import { meegoDisconnect } from '@/runtime/meego/runtime-meego-client'
import { readIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { useMeegoConnection } from '@/lib/work-items/meego/meego-connection-store'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'
import { useIntegrationSubordinateRowClass } from '../presentation/integration-card-presentation'
import { MeegoConnectDialog } from './meego-connect-dialog'
import { MEEGO_INTEGRATION_SECTION_ID } from './task-provider-integration-section-ids'

export function MeegoIntegrationCard(): React.JSX.Element {
  const t = useTranslate()
  const settings = useAppStore((s) => s.settings)
  const mountedRef = useMountedRef()
  const subordinateRowClass = useIntegrationSubordinateRowClass('flex items-center gap-3')
  const { status, checked, checking, readError, refresh } = useMeegoConnection()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [disconnectError, setDisconnectError] = useState<string | null>(null)
  const connected = checked && status.connected
  const remote = hasRemoteProviderRuntime(settings)

  const handleDisconnect = async (): Promise<void> => {
    setDisconnecting(true)
    setDisconnectError(null)
    try {
      await meegoDisconnect(defaultScopeSource(settings))
    } catch (error) {
      if (mountedRef.current) {
        setDisconnectError(
          readIpcErrorMessage(error) ??
            t('components.settings.meego.card.disconnectFailed', 'Could not disconnect Meego.')
        )
      }
    }
    if (mountedRef.current) {
      setDisconnecting(false)
    }
    void refresh()
  }

  return (
    <IntegrationCardShell
      icon={<MeegoIcon className="size-5" />}
      name="Meego"
      settingsSectionId={MEEGO_INTEGRATION_SECTION_ID}
      description={t(
        'components.settings.meego.card.description',
        'Feishu Project and Meegle work items: browse your to-dos and start workspaces from them.'
      )}
      checking={!checked || (checking && !connected)}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={
        connected
          ? t('components.settings.meego.card.connected', 'Connected')
          : readError
            ? t('components.settings.meego.card.unavailable', 'Unavailable')
            : t('components.settings.meego.card.notConnected', 'Not connected')
      }
      actions={
        checked && !connected ? (
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            {t('components.settings.meego.card.connect', 'Connect')}
          </Button>
        ) : null
      }
    >
      {checked ? (
        <IntegrationCardDetails>
          {connected ? (
            <div className={subordinateRowClass}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {status.accountName ?? status.host}
                </p>
                {status.accountName && status.host ? (
                  <p className="truncate text-xs text-muted-foreground">{status.host}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                disabled={disconnecting}
                aria-label={t('components.settings.meego.card.disconnect', 'Disconnect Meego')}
                className="rounded-md p-1 text-muted-foreground/50 transition-colors hover:text-destructive"
              >
                {disconnecting ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Unlink className="size-3.5" />
                )}
              </button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {remote
                ? t(
                    'components.settings.meego.card.remoteHint',
                    'Sign in with your browser. The sign-in is stored on the selected remote runtime.'
                  )
                : t(
                    'components.settings.meego.card.localHint',
                    'Sign in with your browser. Works with project.feishu.cn, meegle.com and self-hosted Meego.'
                  )}
            </p>
          )}
          {status.error ? <p className="text-xs text-destructive">{status.error}</p> : null}
          {readError ? (
            <p role="alert" className="text-xs text-destructive">
              {readError}
            </p>
          ) : null}
          {disconnectError ? <p className="text-xs text-destructive">{disconnectError}</p> : null}
        </IntegrationCardDetails>
      ) : null}
      <MeegoConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialHost={status.host}
      />
    </IntegrationCardShell>
  )
}
