/** Codebase merge-request reads and actions, run on the host that holds the token; spread into the
 *  execution-host routes. */
export const MOBILE_CODEBASE_RPC_METHODS = [
  'codebase.checkRunDetails',
  'codebase.mrAction',
  'codebase.mrComment',
  'codebase.mrDetails',
  'codebase.updateMRTitle'
] as const
