/** How the Checks panel reads git status: what it asks for and how often it retries or polls. */
export const GIT_STATUS_FAILURE_RETRY_MS = 3000
// Why no line stats: the panel reads only dirty/head/branch/upstream, never per-file counts.
export const GIT_STATUS_READ_OPTIONS = { admissionTier: 'status', includeLineStats: false } as const
export const FAST_UPSTREAM_READ = { divergedProbeMode: 'fast' } as const
export const CHECKS_PANEL_GIT_STATUS_MIN_INTERVAL_MS = 3000
export const CHECKS_PANEL_GIT_STATUS_SLOW_BACKOFF = {
  idleMultiplier: 1,
  changeSignalMultiplier: 1,
  maxIntervalMs: 5 * 60_000
}
