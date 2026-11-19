"use client";

import { useEffect, useRef } from "react";
import {
  openEmbedDialog,
  type EmbedAuth,
  type EmbedDialogInstance,
  type EmbedView,
  type ErrorPayload,
} from "@paddle/usage-billing-js";
import type { EmbedSettings } from "./context.tsx";
import { tokenError } from "./token-error.ts";

export interface EmbedDialogProps {
  settings: EmbedSettings;
  view: EmbedView;
  /** Resolved before the dialog opens, so the token is in the iframe's first URL. If it rejects, nothing opens. */
  getAuth: () => Promise<EmbedAuth>;
  onClose: () => void;
  onUpdated: () => void;
  /** The token is in hand and the hidden dialog is loading the embed. */
  onLoading?: () => void;
  /** The embed is ready and the dialog is visible. */
  onReady?: () => void;
  onError?: (error: ErrorPayload) => void;
}

/** React lifecycle around the core package's `openEmbedDialog`; renders nothing itself. */
export function EmbedDialog({ settings, view, getAuth, onClose, onUpdated, onLoading, onReady, onError }: EmbedDialogProps) {
  // Refs, so new callback identities don't reopen the dialog.
  const handlers = useRef({ getAuth, onClose, onUpdated, onLoading, onReady, onError });
  useEffect(() => {
    handlers.current = { getAuth, onClose, onUpdated, onLoading, onReady, onError };
  });

  useEffect(() => {
    let cancelled = false;
    let dialog: EmbedDialogInstance | undefined;
    handlers.current.getAuth().then(
      (auth) => {
        if (cancelled) return;
        handlers.current.onLoading?.();
        dialog = openEmbedDialog({
          environment: settings.environment,
          _baseUrl: settings._baseUrl,
          theme: settings.theme,
          readyTimeoutMs: settings.readyTimeoutMs,
          view,
          ...auth,
          onClose: () => handlers.current.onClose(),
          onUpdated: () => handlers.current.onUpdated(),
          onReady: () => handlers.current.onReady?.(),
          onError: (error) => handlers.current.onError?.(error),
        });
      },
      (err: unknown) => {
        if (!cancelled) handlers.current.onError?.(tokenError(err));
      },
    );
    return () => {
      cancelled = true;
      dialog?.destroy();
    };
  }, [settings, view]);

  return null;
}
