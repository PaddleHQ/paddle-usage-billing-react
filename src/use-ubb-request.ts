"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PaddleUBBClient } from "@paddle/usage-billing-js";
import { usePaddleUBB } from "./context.tsx";

export type RequestStatus = "idle" | "loading" | "success" | "error";

export interface UBBRequestResult<T> {
  status: RequestStatus;
  data?: T;
  error?: Error;
  refresh: () => void;
}

interface Settled<T> {
  key: string;
  client: PaddleUBBClient;
  version: string;
  data?: T;
  error?: Error;
}

/**
 * Runs `fetcher` whenever `key` changes; pass `null` to skip. Data is dropped
 * on key change so one key's figures never render under another's.
 * `initialData` (e.g. from a server component) skips the first fetch.
 */
export function useUBBRequest<T>(
  key: string | null,
  fetcher: (client: PaddleUBBClient, signal: AbortSignal) => Promise<T>,
  { initialData }: { initialData?: T } = {},
): UBBRequestResult<T> {
  const { client, revision } = usePaddleUBB();
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const [nonce, setNonce] = useState(0);
  // Refetch on a local refresh() or a provider-wide invalidate().
  const version = `${revision}:${nonce}`;
  const [settled, setSettled] = useState<Settled<T> | null>(() =>
    key !== null && initialData !== undefined ? { key, client, version, data: initialData } : null,
  );
  // Matched rather than a one-shot flag, so StrictMode's second effect run doesn't fetch either.
  const initial = useRef(settled);

  useEffect(() => {
    if (key === null) return;
    const init = initial.current;
    if (init && init.key === key && init.client === client && init.version === version) return;
    initial.current = null;
    const ctrl = new AbortController();
    fetcherRef.current(client, ctrl.signal).then(
      (data) => {
        if (!ctrl.signal.aborted) setSettled({ key, client, version, data });
      },
      (err: unknown) => {
        if (ctrl.signal.aborted) return;
        const error = err instanceof Error ? err : new Error(String(err));
        // Keep the last good value across a failed refresh of the same key.
        setSettled((prev) => ({ key, client, version, error, data: prev?.key === key ? prev.data : undefined }));
      },
    );
    return () => ctrl.abort();
  }, [client, key, version]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  if (key === null) return { status: "idle", refresh };
  const sameKey = settled?.key === key && settled.client === client;
  if (!sameKey || settled.version !== version) {
    return { status: "loading", data: sameKey ? settled.data : undefined, refresh };
  }
  return { status: settled.error ? "error" : "success", data: settled.data, error: settled.error, refresh };
}
