import { useEffectEvent, useId, useLayoutEffect, useState } from 'react'
import {
  CODEBASE_CONNECT_FAILURE_COPY,
  type CodebaseAuthMode,
  type CodebaseConnectFailureCode,
  type CodebaseConnectResult
} from '../../../../../shared/codebase/codebase-credentials'
import { useMountedRef } from '@/hooks/useMountedRef'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { preventOutsideDismissWhenDirty } from '@/lib/overlay-interaction/outside-dismiss-guard'
import { useTranslate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { codebaseConnect } from '@/runtime/source-control/codebase/runtime-codebase-credentials-client'
import type { Translate } from '@/i18n/use-translate'

type ConnectState = 'idle' | 'connecting' | 'error'

type CodebaseCredentialsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialAuthMode?: CodebaseAuthMode | null
  initialCommand?: string | null
  initialHosts?: readonly string[]
  /** Env vars win over stored credentials, so saving here would have no effect. */
  environmentManaged?: boolean
  /** The host the card shows; a remote server accepts a personal access token only. */
  target: RuntimeClientTarget
  onConnected?: () => void
}

function connectErrorText(
  result: Extract<CodebaseConnectResult, { ok: false }>,
  t: Translate
): string {
  const copy = CODEBASE_CONNECT_FAILURE_COPY
  const code: CodebaseConnectFailureCode | undefined = Object.keys(copy).find(
    (key): key is CodebaseConnectFailureCode => key === result.errorCode
  )
  switch (code) {
    case 'invalidInput':
      return t('components.settings.codebase.credentials.error.invalidInput', copy.invalidInput)
    case 'tokenRequired':
      return t('components.settings.codebase.credentials.error.tokenRequired', copy.tokenRequired)
    case 'commandRequired':
      return t(
        'components.settings.codebase.credentials.error.commandRequired',
        copy.commandRequired
      )
    case 'hostRequired':
      return t('components.settings.codebase.credentials.error.hostRequired', copy.hostRequired)
    case 'commandFailed':
      return t('components.settings.codebase.credentials.error.commandFailed', copy.commandFailed)
    case 'rejected':
      return t('components.settings.codebase.credentials.error.rejected', copy.rejected)
    case 'unreachable':
      return t('components.settings.codebase.credentials.error.unreachable', copy.unreachable)
    case undefined:
      return result.error
  }
}

export function CodebaseCredentialsDialog({
  open,
  onOpenChange,
  initialAuthMode,
  initialCommand,
  initialHosts,
  environmentManaged = false,
  target,
  onConnected
}: CodebaseCredentialsDialogProps): React.JSX.Element {
  const t = useTranslate()
  const mountedRef = useMountedRef()
  const hostsId = useId()
  const tokenId = useId()
  const commandId = useId()
  const errorId = useId()

  const remoteRuntime = target.kind === 'environment'
  const [authMode, setAuthMode] = useState<CodebaseAuthMode>(remoteRuntime ? 'token' : 'command')
  const [hosts, setHosts] = useState('')
  const [token, setToken] = useState('')
  const [command, setCommand] = useState('')
  const [connectState, setConnectState] = useState<ConnectState>('idle')
  const [connectError, setConnectError] = useState<string | null>(null)

  // Reseed stored metadata on each opening; the token always starts empty because main never returns it.
  const seedFromStoredMetadata = useEffectEvent(() => {
    const seedHosts = (initialHosts ?? []).join(', ')
    const seedCommand = initialCommand ?? ''
    setAuthMode(remoteRuntime ? 'token' : (initialAuthMode ?? 'command'))
    setHosts(seedHosts)
    setCommand(seedCommand)
    setToken('')
    setConnectState('idle')
    setConnectError(null)
  })
  useLayoutEffect(() => {
    if (open) {
      seedFromStoredMetadata()
    }
  }, [open])

  const locked = environmentManaged
  const connecting = connectState === 'connecting'
  const isTokenMode = authMode === 'token'
  const hasRequiredFields =
    Boolean(hosts.trim()) && (isTokenMode ? Boolean(token.trim()) : Boolean(command.trim()))
  const canSubmit = !locked && !connecting && hasRequiredFields

  const clearErrorOnEdit = (): void => {
    if (connectState === 'error') {
      setConnectState('idle')
      setConnectError(null)
    }
  }

  const handleOpenChange = (nextOpen: boolean): void => {
    if (!connecting) {
      onOpenChange(nextOpen)
    }
  }

  const isDraftDirty = (): boolean =>
    hosts !== (initialHosts ?? []).join(', ') ||
    (isTokenMode ? token !== '' : command !== (initialCommand ?? ''))
  const guardOutsideDismiss = preventOutsideDismissWhenDirty(isDraftDirty)

  const handleConnect = async (): Promise<void> => {
    if (!canSubmit) {
      return
    }
    setConnectState('connecting')
    setConnectError(null)
    try {
      const result = await codebaseConnect(target, {
        authMode,
        token: isTokenMode ? token.trim() : null,
        command: isTokenMode ? null : command.trim(),
        hosts: hosts.trim()
      })
      if (!mountedRef.current) {
        return
      }
      if (result.ok) {
        setToken('')
        setConnectState('idle')
        onOpenChange(false)
        onConnected?.()
        return
      }
      setConnectState('error')
      setConnectError(connectErrorText(result, t))
    } catch (error) {
      if (mountedRef.current) {
        setConnectState('error')
        setConnectError(
          error instanceof Error
            ? error.message
            : t('components.settings.codebase.credentials.connectFailed', 'Connection failed')
        )
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        size="form"
        scrollable
        busy={connecting}
        onPointerDownOutside={guardOutsideDismiss}
        onInteractOutside={guardOutsideDismiss}
        onKeyDown={(event) => {
          if (!(event.target instanceof HTMLInputElement)) {
            return
          }
          if (event.key === 'Enter' && canSubmit) {
            event.preventDefault()
            void handleConnect()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {t('components.settings.codebase.credentials.title', 'Connect Codebase')}
          </DialogTitle>
          <DialogDescription>
            {locked
              ? t(
                  'components.settings.codebase.credentials.environmentManaged',
                  'Set by ORCA_CODEBASE_* environment variables. Unset them to save one here.'
                )
              : remoteRuntime
                ? t(
                    'components.settings.codebase.credentials.savedOnServer',
                    'Sent to the selected Orca server and stored there. Servers accept a personal access token only.'
                  )
                : t(
                    'components.settings.codebase.credentials.savedLocally',
                    'Saved on this computer. Orca uses it for merge requests on matching Git remotes.'
                  )}
          </DialogDescription>
        </DialogHeader>
        {locked ? null : (
          <div className="flex min-w-0 flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor={hostsId} variant="dialog-field">
                {t('components.settings.codebase.credentials.hosts', 'Git hosts')}
              </Label>
              <Input
                id={hostsId}
                autoFocus
                placeholder={t(
                  'components.settings.codebase.credentials.hostsPlaceholder',
                  'code.example.com'
                )}
                value={hosts}
                onChange={(event) => {
                  setHosts(event.target.value)
                  clearErrorOnEdit()
                }}
                disabled={connecting}
              />
              <p className="text-xs text-muted-foreground">
                {t(
                  'components.settings.codebase.credentials.hostsHint',
                  'The host in your Git remote URL. Separate several with commas.'
                )}
              </p>
            </div>
            {remoteRuntime ? null : (
              <ToggleGroup
                type="single"
                variant="outline"
                className="w-fit"
                value={authMode}
                disabled={connecting}
                onValueChange={(value) => {
                  if ((value !== 'token' && value !== 'command') || connecting) {
                    return
                  }
                  setAuthMode(value)
                  setToken('')
                  clearErrorOnEdit()
                }}
                aria-label={t(
                  'components.settings.codebase.credentials.authModeLabel',
                  'Codebase authentication method'
                )}
              >
                <ToggleGroupItem value="command">
                  {t('components.settings.codebase.credentials.modeCommand', 'Token command')}
                </ToggleGroupItem>
                <ToggleGroupItem value="token">
                  {t('components.settings.codebase.credentials.modeToken', 'Personal access token')}
                </ToggleGroupItem>
              </ToggleGroup>
            )}
            {isTokenMode ? (
              <div className="grid gap-1.5">
                <Label htmlFor={tokenId} variant="dialog-field">
                  {t('components.settings.codebase.credentials.token', 'Personal access token')}
                </Label>
                <Input
                  id={tokenId}
                  type="password"
                  value={token}
                  onChange={(event) => {
                    setToken(event.target.value)
                    clearErrorOnEdit()
                  }}
                  disabled={connecting}
                  aria-invalid={connectState === 'error'}
                  aria-describedby={connectState === 'error' ? errorId : undefined}
                />
              </div>
            ) : (
              <div className="grid gap-1.5">
                <Label htmlFor={commandId} variant="dialog-field">
                  {t('components.settings.codebase.credentials.command', 'Token command')}
                </Label>
                <Input
                  id={commandId}
                  variant="code"
                  placeholder={t(
                    'components.settings.codebase.credentials.commandPlaceholder',
                    'my-cli auth token --json'
                  )}
                  value={command}
                  onChange={(event) => {
                    setCommand(event.target.value)
                    clearErrorOnEdit()
                  }}
                  disabled={connecting}
                  aria-invalid={connectState === 'error'}
                  aria-describedby={connectState === 'error' ? errorId : undefined}
                />
                <p className="text-xs text-muted-foreground">
                  {t(
                    'components.settings.codebase.credentials.commandHint',
                    'Runs without a shell whenever the token expires. It must print the token, or JSON with a jwt or token field.'
                  )}
                </p>
              </div>
            )}
          </div>
        )}
        {connectState === 'error' && connectError ? (
          <DialogError id={errorId}>{connectError}</DialogError>
        ) : null}
        <DialogFooter>
          <DialogCancel>
            {locked
              ? t('components.settings.codebase.credentials.close', 'Close')
              : t('components.settings.codebase.credentials.cancel', 'Cancel')}
          </DialogCancel>
          {locked ? null : (
            <Button size="sm" onClick={() => void handleConnect()} disabled={!canSubmit}>
              {connecting
                ? t('components.settings.codebase.credentials.verifying', 'Verifying…')
                : t('components.settings.codebase.credentials.connect', 'Connect')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
