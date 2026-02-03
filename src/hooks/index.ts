/**
 * Hooks Barrel File
 *
 * Central export point for UI hooks.
 * Note: Browser tools hook moved to @/lib/tools/browser for feature-based organization.
 */

export { useIsMobile } from "./use-mobile";
export {
  usePollingFetch,
  type PollingConfig,
  type UsePollingFetchOptions,
  type UsePollingFetchReturn,
} from "./usePollingFetch";
