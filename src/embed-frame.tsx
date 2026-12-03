"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { mountEmbed, type EmbedInstance, type EmbedPage, type EmbedView, type ErrorPayload } from "@paddle/usage-billing-js";
import { usePaddleUBB } from "./context.tsx";
import { sendTheme } from "./send-theme.ts";
import { tokenError } from "./token-error.ts";

export interface PaddleEmbedFrameProps {
  page: EmbedPage;
  view?: EmbedView;
  title?: string;
  /** Applied to the wrapper element; the iframe inside fills its width. */
  className?: string;
  style?: CSSProperties;
  /** Space held for the embed, in px, until it reports its own height. */
  initialHeight?: number;
  /** Shown in the embed's space while it loads, such as a skeleton. */
  fallback?: ReactNode;
  /** Shown in the embed's space if it fails before it's ready. Once ready, the embed shows its own errors. */
  renderError?: (error: ErrorPayload) => ReactNode;
  /** The embed has loaded its content and is visible. */
  onReady?: () => void;
  /** The embed reported an error, or didn't load in time. Also goes to the provider's `embed.onError`. */
  onError?: (error: ErrorPayload) => void;
}

type FrameState = { status: "loading" } | { status: "ready" } | { status: "error"; error: ErrorPayload };

/**
 * An embed page rendered in the page rather than a dialog (e.g. invoices, or a top-up form), via the
 * core package's `mountEmbed`. It stays invisible until it has loaded, holding its space so nothing
 * shifts, then grows to fit its content. Wallet reads refresh when the embed reports a change.
 */
export function PaddleEmbedFrame({
  page,
  view,
  title = "Billing",
  className,
  style,
  initialHeight = 320,
  fallback,
  renderError,
  onReady,
  onError,
}: PaddleEmbedFrameProps) {
  const { embedSettings, getEmbedAuth, invalidate } = usePaddleUBB();
  const containerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<FrameState>({ status: "loading" });
  const enabled = embedSettings !== null;
  const { environment, _baseUrl, readyTimeoutMs, theme } = embedSettings ?? {};
  // Refs, so new callback identities or a theme change don't remount the embed.
  const latest = useRef({ getEmbedAuth, invalidate, onReady, onError, embedSettings });
  useEffect(() => {
    latest.current = { getEmbedAuth, invalidate, onReady, onError, embedSettings };
  });
  const readyEmbed = useRef<EmbedInstance | undefined>(undefined);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !enabled) return;
    let cancelled = false;
    let embed: EmbedInstance | undefined;
    const fail = (error: ErrorPayload) => {
      // Before ready, the attempt is over; after, the embed shows its own error.
      setState((s) => (s.status === "ready" ? s : { status: "error", error }));
      latest.current.onError?.(error);
      latest.current.embedSettings?.onError?.(error);
    };
    latest.current.getEmbedAuth().then(
      (auth) => {
        if (cancelled) return;
        embed = mountEmbed(container, {
          environment,
          _baseUrl,
          readyTimeoutMs,
          page,
          view,
          mode: "inline",
          ...auth,
          title,
          initialHeight,
          onUpdated: () => latest.current.invalidate(),
          onReady: () => {
            readyEmbed.current = embed;
            sendTheme(embed, latest.current.embedSettings?.theme);
            setState({ status: "ready" });
            latest.current.onReady?.();
          },
          onError: fail,
        });
      },
      (err: unknown) => {
        if (!cancelled) fail(tokenError(err));
      },
    );
    return () => {
      cancelled = true;
      readyEmbed.current = undefined;
      embed?.destroy();
      setState({ status: "loading" });
    };
  }, [enabled, environment, _baseUrl, readyTimeoutMs, page, view, title, initialHeight]);

  useEffect(() => sendTheme(readyEmbed.current, theme), [theme]);

  if (!embedSettings) {
    return <p style={{ margin: 0, fontSize: 12, opacity: 0.7 }}>Set the `embed` option on PaddleUBBProvider to show this.</p>;
  }
  const overlay = state.status === "loading" ? fallback : state.status === "error" ? renderError?.(state.error) : null;
  // Hold the space until ready: the iframe only exists once the token arrives, and never if it fails.
  const minHeight = state.status === "ready" ? undefined : initialHeight;
  return (
    <div className={className} style={{ position: "relative", minHeight, ...style }}>
      <div ref={containerRef} />
      {overlay != null && overlay !== false && <div style={{ position: "absolute", inset: 0 }}>{overlay}</div>}
    </div>
  );
}
