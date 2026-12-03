"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createPaddleUBBClient,
  type EmbedAuth,
  type EmbedLocation,
  type EmbedView,
  type ErrorPayload,
  type PaddleUBBClient,
  type ThemePayload,
} from "@paddle/usage-billing-js";
import { EmbedDialog } from "./embed-dialog.tsx";

/** What your backend returns for the embed: the same shape as the Node SDK's token response. */
export interface CustomerAuthToken {
  customerAuthToken: string;
  /** Seconds until the token expires, counted from when it was issued. */
  expiresIn: number;
}

/** How embeds are shown: where they're served from, their theme and how long to wait for them. */
export interface EmbedSettings extends EmbedLocation {
  theme?: ThemePayload;
  /** How long to wait for an embed to load before it fails with `ready_timeout`. Defaults to 10 seconds. */
  readyTimeoutMs?: number;
  /** An embed reported an error, or didn't load in time. */
  onError?: (error: ErrorPayload) => void;
}

export interface PaddleUBBEmbedOptions extends EmbedSettings {
  /**
   * Fetches a short-lived customer auth token from your backend: the embed's only credential.
   * Called when the embed opens or mounts and there's no cached token with enough time left, so
   * tokens are only generated when needed. If it fails, the embed doesn't open and `onError` gets
   * `customer_auth_token_failed`.
   */
  getCustomerAuthToken: () => Promise<CustomerAuthToken>;
}

/**
 * Where the billing dialog is: `authorizing` while the customer auth token is fetched, `loading`
 * while the hidden dialog loads the embed, then `open` once it's visible. `error` means it failed
 * before it opened; `embedError` says why. Use it to show a spinner on the button that opened it,
 * or your own placeholder until it's `open`.
 */
export type EmbedStatus = "closed" | "authorizing" | "loading" | "open" | "error";

export interface PaddleUBBContextValue {
  client: PaddleUBBClient;
  /** Bumped when a write happens elsewhere (e.g. in the embed), so reads refetch. */
  revision: number;
  invalidate: () => void;
  embedEnabled: boolean;
  embedSettings: EmbedSettings | null;
  /** The customer auth token for the embed's URL hash, reused until it's close to expiring. Rejects if it can't be fetched. */
  getEmbedAuth: () => Promise<EmbedAuth>;
  /** Opens the embeddable service for write flows such as top-ups and plan changes. */
  openEmbed: (view?: EmbedView) => void;
  embedStatus: EmbedStatus;
  /** The view the dialog is opening or showing, or null when it's closed. */
  embedView: EmbedView | null;
  /** Why the dialog failed to open, when `embedStatus` is `error`. */
  embedError: ErrorPayload | null;
}

export interface PaddleUBBProviderProps {
  /** Create once with `createPaddleUBBClient`; a new instance refetches everything. Reads `/api/paddle-ubb/wallet` by default. */
  client?: PaddleUBBClient;
  /** Without it, write actions are hidden. An inline object is fine: only changed values take effect. */
  embed?: PaddleUBBEmbedOptions;
  children: ReactNode;
}

const defaultClient = createPaddleUBBClient();

interface CachedToken {
  customerAuthToken: string;
  /** Epoch ms on this browser's clock, worked out from `expiresIn` when the token arrived. */
  deadline: number;
}

// Fetch a new token once less than this is left, so the embed never gets one that expires mid-session.
const TOKEN_REFRESH_MARGIN_MS = 5 * 60_000;

const PaddleUBBContext = createContext<PaddleUBBContextValue | null>(null);

/** The customer comes from the server session, so remount (`key={userId}`) when the signed-in user changes. */
export function PaddleUBBProvider({ client = defaultClient, embed, children }: PaddleUBBProviderProps) {
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<{
    view: EmbedView;
    status: Exclude<EmbedStatus, "closed">;
    error?: ErrorPayload;
  } | null>(null);

  // Callbacks go through a ref and settings are keyed on their values, so a new `embed` object
  // with the same contents doesn't reopen the dialog or remount embeds.
  const embedRef = useRef(embed);
  useEffect(() => {
    embedRef.current = embed;
  });
  const hasEmbed = Boolean(embed);
  const environment = embed?.environment;
  const baseUrl = embed?._baseUrl;
  const readyTimeoutMs = embed?.readyTimeoutMs;
  const themeMode = embed?.theme?.mode;
  const forwardError = useCallback((error: ErrorPayload) => embedRef.current?.onError?.(error), []);
  // Always built, and gated on `hasEmbed`: React's lint treats it as ref-derived (via `forwardError`),
  // so render code mustn't branch on it directly.
  const settings = useMemo(
    (): EmbedSettings => ({
      environment,
      _baseUrl: baseUrl,
      readyTimeoutMs,
      theme: themeMode ? { mode: themeMode } : undefined,
      onError: forwardError,
    }),
    [environment, baseUrl, readyTimeoutMs, themeMode, forwardError],
  );

  const invalidate = useCallback(() => setRevision((r) => r + 1), []);

  // A ref, not state: the token stays out of the context value, and a new one re-renders nothing.
  // Remounting the provider for a new customer clears it.
  const tokenCache = useRef<{ token?: CachedToken; pending?: Promise<CachedToken> }>({});

  const getEmbedAuth = useCallback(async (): Promise<EmbedAuth> => {
    const current = embedRef.current;
    if (!current) throw new Error("PaddleUBBProvider has no `embed` option");
    const cache = tokenCache.current;
    const cached = cache.token;
    if (cached && cached.deadline - Date.now() > TOKEN_REFRESH_MARGIN_MS) {
      return { customerAuthToken: cached.customerAuthToken };
    }
    // Overlapping opens share one request.
    cache.pending ??= current
      .getCustomerAuthToken()
      .then(({ customerAuthToken, expiresIn }) => (cache.token = { customerAuthToken, deadline: Date.now() + expiresIn * 1000 }))
      .finally(() => (cache.pending = undefined));
    return { customerAuthToken: (await cache.pending).customerAuthToken };
  }, []);
  const closeEmbed = useCallback(() => setDialog(null), []);
  const setDialogStatus = useCallback(
    (status: "loading" | "open") => setDialog((d) => (d ? { ...d, status } : d)),
    [],
  );
  const onDialogLoading = useCallback(() => setDialogStatus("loading"), [setDialogStatus]);
  const onDialogReady = useCallback(() => setDialogStatus("open"), [setDialogStatus]);
  const onDialogError = useCallback(
    (error: ErrorPayload) => {
      embedRef.current?.onError?.(error);
      // Once it's open, the embed shows its own error; before that, the attempt is over.
      setDialog((d) => (d && d.status !== "open" ? { view: d.view, status: "error", error } : d));
    },
    [],
  );
  const openEmbed = useCallback(
    (view: EmbedView = "billing") => {
      if (!hasEmbed) {
        console.warn("[usage-based-billing] openEmbed called without an `embed` option on PaddleUBBProvider");
        return;
      }
      // Asking for the view that's already opening or open changes nothing; after an error it retries.
      setDialog((d) => (d?.view === view && d.status !== "error" ? d : { view, status: "authorizing" }));
    },
    [hasEmbed],
  );

  const value = useMemo(
    (): PaddleUBBContextValue => ({
      client,
      revision,
      invalidate,
      embedEnabled: hasEmbed,
      embedSettings: hasEmbed ? settings : null,
      getEmbedAuth,
      openEmbed,
      embedStatus: dialog?.status ?? "closed",
      embedView: dialog?.view ?? null,
      embedError: dialog?.error ?? null,
    }),
    [client, revision, invalidate, hasEmbed, settings, getEmbedAuth, openEmbed, dialog],
  );

  return (
    <PaddleUBBContext.Provider value={value}>
      {children}
      {hasEmbed && dialog && dialog.status !== "error" && (
        <EmbedDialog
          settings={settings}
          view={dialog.view}
          getAuth={getEmbedAuth}
          onClose={closeEmbed}
          onUpdated={invalidate}
          onLoading={onDialogLoading}
          onReady={onDialogReady}
          onError={onDialogError}
        />
      )}
    </PaddleUBBContext.Provider>
  );
}

export function usePaddleUBB(): PaddleUBBContextValue {
  const ctx = useContext(PaddleUBBContext);
  if (!ctx) throw new Error("usePaddleUBB must be used inside <PaddleUBBProvider>");
  return ctx;
}
