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
import { sendTheme } from "./send-theme.ts";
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
  const { environment, _baseUrl, readyTimeoutMs, theme } = settings;
  // Refs, so new callback identities or a theme change don't reopen the dialog.
  const latest = useRef({ getAuth, onClose, onUpdated, onLoading, onReady, onError, theme });
  useEffect(() => {
    latest.current = { getAuth, onClose, onUpdated, onLoading, onReady, onError, theme };
  });
  const readyDialog = useRef<EmbedDialogInstance | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    let dialog: EmbedDialogInstance | undefined;
    latest.current.getAuth().then(
      (auth) => {
        if (cancelled) return;
        latest.current.onLoading?.();
        dialog = openEmbedDialog({
          environment,
          _baseUrl,
          readyTimeoutMs,
          view,
          ...auth,
          onClose: () => latest.current.onClose(),
          onUpdated: () => latest.current.onUpdated(),
          onReady: () => {
            readyDialog.current = dialog;
            sendTheme(dialog, latest.current.theme);
            latest.current.onReady?.();
          },
          onError: (error) => latest.current.onError?.(error),
        });
      },
      (err: unknown) => {
        if (!cancelled) latest.current.onError?.(tokenError(err));
      },
    );
    return () => {
      cancelled = true;
      readyDialog.current = undefined;
      dialog?.destroy();
    };
  }, [environment, _baseUrl, readyTimeoutMs, view]);

  useEffect(() => sendTheme(readyDialog.current, theme), [theme]);

  return null;
}
