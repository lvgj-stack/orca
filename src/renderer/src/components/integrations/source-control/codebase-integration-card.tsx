import { useCallback, useEffect, useRef, useState } from 'react'
import { GitMerge, LoaderCircle, Unlink } from 'lucide-react'
import type { CodebaseConnectionStatus } from '../../../../../shared/codebase/codebase-credentials'
import { Button } from '@/components/ui/button'
import { useMountedRef } from '@/hooks/useMountedRef'
import { readIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { useTranslate } from '@/i18n/use-translate'
import { UnsealedCredentialNotice } from '../../provider-accounts/UnsealedCredentialNotice'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'
import { useIntegrationSubordinateRowClass } from '../presentation/integration-card-presentation'
import { tokenProviderStatusLabel } from './token-source-control-status'
import { CodebaseCredentialsDialog } from './codebase-credentials-dialog'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  codebaseCredentialStatus,
  codebaseDisconnect,
  CodebaseHostOutdatedError
} from '@/runtime/source-control/codebase/runtime-codebase-credentials-client'

const LOCAL_TARGET: RuntimeClientTarget = { kind: 'local' }

// This computer's credential: forge calls for local and SSH repositories run here. A paired Orca server
// reads its own ORCA_CODEBASE_* environment, or a token saved there through codebase.connect.
export function CodebaseIntegrationCard(): React.JSX.Element {
  return <CodebaseHostIntegrationCard target={LOCAL_TARGET} />
}

/** Removes the saved credential; resolves to an error message, or null on success. */
async function disconnectCodebaseCredential(
  target: RuntimeClientTarget,
  fallback: string
): Promise<string | null> {
  try {
    await codebaseDisconnect(target)
    return null
  } catch (error) {
    return readIpcErrorMessage(error) ?? fallback
  }
}

export function CodebaseHostIntegrationCard({
  target
}: {
  target: RuntimeClientTarget | null
}): React.JSX.Element {
  const t = useTranslate()
  const remoteHost = target?.kind === 'environment'
  const mountedRef = useMountedRef()
  const subordinateRowClass = useIntegrationSubordinateRowClass('flex items-center gap-3')
  const [connection, setConnection] = useState<CodebaseConnectionStatus | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [disconnectError, setDisconnectError] = useState<string | null>(null)
  const loadGenerationRef = useRef(0)

  // Metadata only: mounting must not decrypt secrets, run the token command, or prompt the keychain.
  const loadConnection = useCallback(async () => {
    const generation = ++loadGenerationRef.current
    if (!target) {
      return
    }
    try {
      const next = await codebaseCredentialStatus(target)
      if (mountedRef.current && generation === loadGenerationRef.current) {
        setConnection(next)
        setLoadError(null)
      }
    } catch (error) {
      if (mountedRef.current && generation === loadGenerationRef.current) {
        setLoadError(
          error instanceof CodebaseHostOutdatedError
            ? error.message
            : t(
                'components.settings.codebase.card.statusLoadFailed',
                'Could not check for a saved Codebase credential.'
              )
        )
      }
    }
  }, [mountedRef, t, target])

  useEffect(() => {
    void loadConnection()
  }, [loadConnection])

  const checking = connection === null && loadError === null
  const connected = connection?.configured === true && connection.authMode !== null
  const envManaged = connection?.source === 'environment'
  const storedCredential = connection?.source === 'stored'
  const hostSummary = connection?.hosts.join(', ') ?? ''
  const authModeLabel =
    connection?.authMode === 'command'
      ? t('components.settings.codebase.card.authModeCommand', 'Token command')
      : connection?.authMode === 'token'
        ? t('components.settings.codebase.card.authModeToken', 'Personal access token')
        : null
  const credentialSummary = [authModeLabel, hostSummary].filter(Boolean).join(' · ')

  const handleDisconnect = async (): Promise<void> => {
    if (!target) {
      return
    }
    setDisconnecting(true)
    setDisconnectError(null)
    const error = await disconnectCodebaseCredential(
      target,
      t(
        'components.settings.codebase.card.disconnectFailed',
        'Could not remove the saved Codebase credential.'
      )
    )
    if (mountedRef.current) {
      setDisconnectError(error)
      setDisconnecting(false)
    }
    void loadConnection()
  }

  return (
    <IntegrationCardShell
      icon={<GitMerge className="size-5" />}
      name="Codebase"
      description={
        connected && connection?.account
          ? t(
              'components.settings.codebase.card.connectedDescription',
              '{{value0}} · Merge requests, checks and reviews',
              { value0: connection.account }
            )
          : t(
              'components.settings.codebase.card.description',
              'Merge requests, checks and reviews for Codebase-hosted repositories.'
            )
      }
      checking={checking}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={tokenProviderStatusLabel(
        {
          configured: connected,
          hasAccount: Boolean(connection?.account) || envManaged,
          status: loadError ? 'unavailable' : 'not-configured'
        },
        t
      )}
      actions={
        !checking && !envManaged ? (
          <Button
            variant={storedCredential ? 'outline' : 'default'}
            size="sm"
            onClick={() => setDialogOpen(true)}
          >
            {storedCredential
              ? t('components.settings.codebase.card.edit', 'Edit credentials')
              : t('components.settings.codebase.card.connect', 'Connect')}
          </Button>
        ) : null
      }
    >
      {checking ? null : (
        <IntegrationCardDetails>
          <UnsealedCredentialNotice
            protection={connection?.credentialProtection ?? null}
            credentialName={t(
              'components.settings.codebase.card.credentialName',
              'Your Codebase token'
            )}
          />
          {connected ? (
            <div className={subordinateRowClass}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {connection?.account ?? hostSummary}
                </p>
                {credentialSummary ? (
                  <p className="truncate text-xs text-muted-foreground">{credentialSummary}</p>
                ) : null}
              </div>
              {storedCredential ? (
                <button
                  onClick={() => void handleDisconnect()}
                  disabled={disconnecting}
                  aria-label={t(
                    'components.settings.codebase.card.disconnect',
                    'Disconnect Codebase'
                  )}
                  className="rounded-md p-1 text-muted-foreground/50 transition-colors hover:text-destructive"
                >
                  {disconnecting ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <Unlink className="size-3.5" />
                  )}
                </button>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {remoteHost
                ? t(
                    'components.settings.codebase.card.remoteSetupHint',
                    'Save a personal access token on this Orca server, or set ORCA_CODEBASE_HOSTS with ORCA_CODEBASE_TOKEN or ORCA_CODEBASE_TOKEN_COMMAND where it runs.'
                  )
                : t(
                    'components.settings.codebase.card.setupHint',
                    'Connect with a personal access token, or a CLI command that prints a short-lived token. Remote Orca servers read ORCA_CODEBASE_HOSTS with ORCA_CODEBASE_TOKEN or ORCA_CODEBASE_TOKEN_COMMAND.'
                  )}
            </p>
          )}
          {envManaged ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'components.settings.codebase.card.environmentManaged',
                'Configured by ORCA_CODEBASE_* environment variables.'
              )}
            </p>
          ) : null}
          {disconnectError ? <p className="text-xs text-destructive">{disconnectError}</p> : null}
          {loadError ? (
            <p role="alert" className="text-xs text-destructive">
              {loadError}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => void loadConnection()}>
              {t('components.settings.codebase.card.recheck', 'Re-check')}
            </Button>
          </div>
        </IntegrationCardDetails>
      )}
      {target ? (
        <CodebaseCredentialsDialog
          target={target}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          initialAuthMode={connection?.authMode}
          initialCommand={connection?.command}
          initialHosts={connection?.hosts}
          environmentManaged={envManaged}
          onConnected={() => void loadConnection()}
        />
      ) : null}
    </IntegrationCardShell>
  )
}
