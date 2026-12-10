"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { createPaddleUBBClient, type PaddleUBBClient } from "@paddle/usage-billing-js";

export interface PaddleUBBContextValue {
  client: PaddleUBBClient;
  /** Bumped when a write happens elsewhere, so reads refetch. */
  revision: number;
  invalidate: () => void;
}

export interface PaddleUBBProviderProps {
  /** Create once with `createPaddleUBBClient`; a new instance refetches everything. Reads `/api/paddle-ubb/wallet` by default. */
  client?: PaddleUBBClient;
  children: ReactNode;
}

const defaultClient = createPaddleUBBClient();

const PaddleUBBContext = createContext<PaddleUBBContextValue | null>(null);

/** The customer comes from the server session, so remount (`key={userId}`) when the signed-in user changes. */
export function PaddleUBBProvider({ client = defaultClient, children }: PaddleUBBProviderProps) {
  const [revision, setRevision] = useState(0);
  const invalidate = useCallback(() => setRevision((r) => r + 1), []);

  const value = useMemo((): PaddleUBBContextValue => ({ client, revision, invalidate }), [client, revision, invalidate]);

  return <PaddleUBBContext.Provider value={value}>{children}</PaddleUBBContext.Provider>;
}

export function usePaddleUBB(): PaddleUBBContextValue {
  const ctx = useContext(PaddleUBBContext);
  if (!ctx) throw new Error("usePaddleUBB must be used inside <PaddleUBBProvider>");
  return ctx;
}
