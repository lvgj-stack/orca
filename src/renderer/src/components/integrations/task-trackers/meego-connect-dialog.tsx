import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Copy, ExternalLink, LoaderCircle } from 'lucide-react'
import {
  MEEGO_DEFAULT_HOST,
  MEEGO_HOST_PRESETS,
  type MeegoSignInChallenge
} from '../../../../../shared/meego/meego-types'
import { normalizeMeegoHost } from '../../../../../shared/meego/meego-links'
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
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useEnvironmentRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import {
  meegoCancelSignIn,
  meegoPollSignIn,
  meegoStartSignIn
} from '@/runtime/meego/runtime-meego-client'
import { setMeegoConnectionStatus } from '@/lib/work-items/meego/meego-connection-store'

/** Device-code polls must not outpace the server's interval (RFC 8628 §3.5). */
const POLL_INTERVAL_MS = 5_000
const CUSTOM_HOST = 'custom'

type Phase = 'idle' | 'starting' | 'waiting'

/** Sign-in pages need the user's browser session, so they always open in the system browser. */
function openSignInPage(url: string): void {
  openAppHttpLink(url, { destination: 'system' })
}

export function MeegoConnectDialog({
  target,
  open,
  onOpenChange,
  initialHost,
  onConnected
}: {
  /** The runtime that stores the sign-in and serves Meego reads. */
  target: RuntimeClientTarget
  open: boolean
  onOpenChange: (open: boolean) => void
  initialHost?: string | null
  onConnected?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const hostId = useId()
  const errorId = useId()
  const mountedRef = useMountedRef()
  const presetHosts: readonly string[] = MEEGO_HOST_PRESETS.map((preset) => preset.host)
  const startHost = initialHost ?? MEEGO_DEFAULT_HOST
  const [preset, setPreset] = useState(presetHosts.includes(startHost) ? startHost : CUSTOM_HOST)
  const [customHost, setCustomHost] = useState(presetHosts.includes(startHost) ? '' : startHost)
  const [phase, setPhase] = useState<Phase>('idle')
  const [challenge, setChallenge] = useState<MeegoSignInChallenge | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const attemptRef = useRef<string | null>(null)

  const contextKey = useEnvironmentRuntimeContextKey(runtimeTargetEnvironmentId(target))
  const host = preset === CUSTOM_HOST ? normalizeMeegoHost(customHost) : preset

  const reset = (): void => {
    const attemptId = attemptRef.current
    attemptRef.current = null
    if (attemptId) {
      void meegoCancelSignIn(target, attemptId)
    }
    setPhase('idle')
    setChallenge(null)
    setCopied(false)
  }

  const handleOpenChange = (next: boolean): void => {
    if (!next) {
      reset()
      setError(null)
    }
    onOpenChange(next)
  }

  const start = async (): Promise<void> => {
    if (!host) {
      setError(t('components.settings.meego.connect.invalidHost', 'Enter a valid Meego domain.'))
      return
    }
    setError(null)
    setPhase('starting')
    const result = await meegoStartSignIn(target, host)
    if (!mountedRef.current) {
      return
    }
    if (!result.ok) {
      setPhase('idle')
      setError(result.error)
      return
    }
    attemptRef.current = result.data.attemptId
    setChallenge(result.data)
    setPhase('waiting')
    openSignInPage(result.data.verificationUrl)
  }

  const finishSignIn = useEffectEvent((result: Awaited<ReturnType<typeof meegoPollSignIn>>) => {
    attemptRef.current = null
    setPhase('idle')
    setChallenge(null)
    if (result.status === 'connected') {
      setMeegoConnectionStatus(target, contextKey, result.connection)
      onConnected?.()
      onOpenChange(false)
      return
    }
    setError(
      result.status === 'expired'
        ? t('components.settings.meego.connect.expired', 'The sign-in code expired. Start again.')
        : result.status === 'denied'
          ? t('components.settings.meego.connect.denied', 'Access was declined in Meego.')
          : result.status === 'error'
            ? result.message
            : null
    )
  })

  const attemptId = challenge?.attemptId ?? null
  useEffect(() => {
    if (phase !== 'waiting' || !attemptId) {
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const poll = async (): Promise<void> => {
      const result = await meegoPollSignIn(target, attemptId)
      if (cancelled || attemptRef.current !== attemptId) {
        return
      }
      if (result.status === 'pending') {
        timer = setTimeout(() => void poll(), POLL_INTERVAL_MS)
        return
      }
      finishSignIn(result)
    }
    timer = setTimeout(() => void poll(), POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      if (timer) {
        clearTimeout(timer)
      }
    }
  }, [attemptId, phase, target])

  const copyCode = (): void => {
    if (!challenge) {
      return
    }
    void navigator.clipboard.writeText(challenge.userCode).then(() => {
      if (mountedRef.current) {
        setCopied(true)
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('components.settings.meego.connect.title', 'Connect Meego')}</DialogTitle>
          <DialogDescription>
            {t(
              'components.settings.meego.connect.description',
              'Sign in to Feishu Project or Meegle in your browser. Orca then lists your work items in Tasks.'
            )}
          </DialogDescription>
        </DialogHeader>
        {phase === 'waiting' && challenge ? (
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {t(
                'components.settings.meego.connect.waiting',
                'Approve Orca in the browser page that just opened. If it asks for a code, enter:'
              )}
            </p>
            <div className="flex items-center gap-2">
              <code className="rounded-md border border-border bg-muted px-3 py-1.5 font-mono text-base tracking-widest text-foreground">
                {challenge.userCode}
              </code>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={copyCode}
                aria-label={t('components.settings.meego.connect.copyCode', 'Copy code')}
              >
                <Copy className="size-3.5" />
                {copied
                  ? t('components.settings.meego.connect.copied', 'Copied')
                  : t('components.settings.meego.connect.copy', 'Copy')}
              </Button>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" />
              {t('components.settings.meego.connect.polling', 'Waiting for approval on {{host}}…', {
                host: challenge.host
              })}
            </div>
            <Button
              type="button"
              variant="link"
              size="inlineText"
              className="w-fit"
              onClick={() => openSignInPage(challenge.verificationUrl)}
            >
              <ExternalLink className="size-3" />
              {t('components.settings.meego.connect.reopen', 'Open the sign-in page again')}
            </Button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            <ToggleGroup
              type="single"
              variant="outline"
              className="w-fit"
              value={preset}
              disabled={phase !== 'idle'}
              onValueChange={(value) => {
                if (value) {
                  setPreset(value)
                  setError(null)
                }
              }}
              aria-label={t('components.settings.meego.connect.siteLabel', 'Meego site')}
            >
              {MEEGO_HOST_PRESETS.map((entry) => (
                <ToggleGroupItem key={entry.host} value={entry.host}>
                  {entry.label}
                </ToggleGroupItem>
              ))}
              <ToggleGroupItem value={CUSTOM_HOST}>
                {t('components.settings.meego.connect.custom', 'Self-hosted')}
              </ToggleGroupItem>
            </ToggleGroup>
            {preset === CUSTOM_HOST ? (
              <div className="grid gap-1.5">
                <Label htmlFor={hostId} variant="dialog-field">
                  {t('components.settings.meego.connect.host', 'Meego domain')}
                </Label>
                <Input
                  id={hostId}
                  autoFocus
                  placeholder={t(
                    'components.settings.meego.connect.hostPlaceholder',
                    'project.example.com'
                  )}
                  value={customHost}
                  onChange={(event) => {
                    setCustomHost(event.target.value)
                    setError(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && host) {
                      void start()
                    }
                  }}
                  disabled={phase !== 'idle'}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? errorId : undefined}
                />
                <p className="text-xs text-muted-foreground">
                  {t(
                    'components.settings.meego.connect.hostHint',
                    'The domain in your Meego work item links.'
                  )}
                </p>
              </div>
            ) : null}
          </div>
        )}
        {error ? <DialogError id={errorId}>{error}</DialogError> : null}
        <DialogFooter>
          <DialogCancel>{t('components.settings.meego.connect.cancel', 'Cancel')}</DialogCancel>
          {phase === 'waiting' ? (
            <Button size="sm" variant="outline" onClick={reset}>
              {t('components.settings.meego.connect.restart', 'Start over')}
            </Button>
          ) : (
            <Button size="sm" onClick={() => void start()} disabled={!host || phase !== 'idle'}>
              {phase === 'starting' ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
              {t('components.settings.meego.connect.signIn', 'Sign in with browser')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
