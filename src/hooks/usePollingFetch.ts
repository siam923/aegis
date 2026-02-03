"use client";

import { useState, useEffect, useRef, useCallback } from "react";

export interface PollingConfig {
  /** Maximum number of poll attempts (default: 5) */
  maxAttempts?: number;
  /** Interval between polls in ms (default: 10000) */
  interval?: number;
  /** Condition to stop polling - return true to stop */
  shouldStop?: (data: unknown) => boolean;
  /** Condition to mark as timed out - return true if status indicates still processing */
  isStillProcessing?: (data: unknown) => boolean;
}

export interface UsePollingFetchOptions<T> {
  /** Fetch function that returns the data */
  fetchFn: () => Promise<T | null>;
  /** Initial fetch on mount (default: true) */
  fetchOnMount?: boolean;
  /** Polling configuration */
  polling?: PollingConfig;
  /** Callback when polling times out while still processing */
  onPollTimeout?: (data: T | null) => void;
}

export interface UsePollingFetchReturn<T> {
  /** Current data */
  data: T | null;
  /** Loading state for initial fetch */
  isLoading: boolean;
  /** Whether currently polling */
  isPolling: boolean;
  /** Current poll attempt count */
  pollCount: number;
  /** Whether polling timed out while data was still processing */
  pollTimedOut: boolean;
  /** Manually fetch data once */
  fetch: () => Promise<T | null>;
  /** Start polling (resets timeout state) */
  startPolling: () => Promise<void>;
  /** Stop polling */
  stopPolling: () => void;
  /** Reset timeout state */
  resetTimeout: () => void;
  /** Set data manually (useful after mutations) */
  setData: (data: T | null) => void;
}

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_INTERVAL = 10000; // 10 seconds

/**
 * A reusable hook for fetching data with optional manual polling support.
 *
 * @example
 * ```tsx
 * const { data, isPolling, pollTimedOut, startPolling, fetch } = usePollingFetch({
 *   fetchFn: () => getResumeStatus(id, token),
 *   polling: {
 *     maxAttempts: 5,
 *     interval: 10000,
 *     shouldStop: (data) => data?.status === 'completed' || data?.status === 'failed',
 *     isStillProcessing: (data) => data?.status === 'processing' || data?.status === 'pending',
 *   },
 *   onPollTimeout: () => toast.info("Still processing..."),
 * });
 * ```
 */
export function usePollingFetch<T>({
  fetchFn,
  fetchOnMount = true,
  polling = {},
  onPollTimeout,
}: UsePollingFetchOptions<T>): UsePollingFetchReturn<T> {
  const {
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    interval = DEFAULT_INTERVAL,
    shouldStop,
    isStillProcessing,
  } = polling;

  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(fetchOnMount);
  const [isPolling, setIsPolling] = useState(false);
  const [pollCount, setPollCount] = useState(0);
  const [pollTimedOut, setPollTimedOut] = useState(false);

  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  // Single fetch
  const fetch = useCallback(async (): Promise<T | null> => {
    try {
      const result = await fetchFn();
      if (isMountedRef.current) {
        setData(result);
      }
      return result;
    } catch (error) {
      console.error("[usePollingFetch] Fetch error:", error);
      return null;
    }
  }, [fetchFn]);

  // Initial fetch on mount
  useEffect(() => {
    if (!fetchOnMount) return;

    const init = async () => {
      setIsLoading(true);
      await fetch();
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    };
    init();
  }, [fetch, fetchOnMount]);

  // Stop polling
  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setIsPolling(false);
    setPollCount(0);
  }, []);

  // Reset timeout state
  const resetTimeout = useCallback(() => {
    setPollTimedOut(false);
  }, []);

  // Start polling
  const startPolling = useCallback(async () => {
    // Clear any existing timer
    stopPolling();

    setIsPolling(true);
    setPollCount(0);
    setPollTimedOut(false);

    const poll = async (attempt: number) => {
      if (!isMountedRef.current) return;

      const result = await fetch();

      // Check if should stop
      const shouldStopPolling = !result ||
        (shouldStop && shouldStop(result)) ||
        attempt >= maxAttempts;

      if (shouldStopPolling) {
        if (isMountedRef.current) {
          setIsPolling(false);
          setPollCount(0);

          // Check if timed out while still processing
          if (
            attempt >= maxAttempts &&
            result &&
            isStillProcessing &&
            isStillProcessing(result)
          ) {
            setPollTimedOut(true);
            onPollTimeout?.(result);
          }
        }
        return;
      }

      // Continue polling
      if (isMountedRef.current) {
        setPollCount(attempt + 1);
        pollTimerRef.current = setTimeout(() => poll(attempt + 1), interval);
      }
    };

    await poll(1);
  }, [fetch, maxAttempts, interval, shouldStop, isStillProcessing, onPollTimeout, stopPolling]);

  return {
    data,
    isLoading,
    isPolling,
    pollCount,
    pollTimedOut,
    fetch,
    startPolling,
    stopPolling,
    resetTimeout,
    setData,
  };
}

export default usePollingFetch;
