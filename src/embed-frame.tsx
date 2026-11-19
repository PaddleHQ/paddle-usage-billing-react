"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { mountEmbed, type EmbedInstance, type EmbedPage, type EmbedView, type ErrorPayload } from "@paddle/usage-billing-js";
import { usePaddleUBB } from "./context.tsx";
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
  const latest = useRef({ getEmbedAuth, invalidate, onReady, onError });
  useEffect(() => {
    latest.current = { getEmbedAuth, invalidate, onReady, onError };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !embedSettings) return;
    let cancelled = false;
    let embed: EmbedInstance | undefined;
    const fail = (error: ErrorPayload) => {
      // Before ready, the attempt is over; after, the embed shows its own error.
      setState((s) => (s.status === "ready" ? s : { status: "error", error }));
      latest.current.onError?.(error);
      embedSettings.onError?.(error);
    };
    latest.current.getEmbedAuth().then(
      (auth) => {
        if (cancelled) return;
        embed = mountEmbed(container, {
          environment: embedSettings.environment,
          _baseUrl: embedSettings._baseUrl,
          theme: embedSettings.theme,
          readyTimeoutMs: embedSettings.readyTimeoutMs,
          page,
          view,
          mode: "inline",
          ...auth,
          title,
          initialHeight,
          onUpdated: () => latest.current.invalidate(),
          onReady: () => {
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
      embed?.destroy();
      setState({ status: "loading" });
    };
  }, [embedSettings, page, view, title, initialHeight]);

  if (!embedSettings) {
    return <p style={{ margin: 0, fontSize: 12, opacity: 0.7 }}>Set the `embed` option on PaddleUBBProvider to show this.</p>;
  }
  const overlay = state.status === "loading" ? fallback : state.status === "error" ? renderError?.(state.error) : null;
  return (
    <div className={className} style={{ position: "relative", ...style }}>
      <div ref={containerRef} />
      {overlay != null && overlay !== false && <div style={{ position: "absolute", inset: 0 }}>{overlay}</div>}
    </div>
  );
}
