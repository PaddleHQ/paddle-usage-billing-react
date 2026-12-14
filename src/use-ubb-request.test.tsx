import { act, renderHook, waitFor } from "@testing-library/react";
import type { PaddleUBBClient } from "@paddle/usage-billing-js";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { PaddleUBBProvider } from "./context.tsx";
import { useUBBRequest } from "./use-ubb-request.ts";
import { fakeClient, wallet } from "../test/utils.tsx";

type Fetcher<T> = (client: PaddleUBBClient, signal: AbortSignal) => Promise<T>;

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const client = fakeClient(async () => wallet());
const wrapper = ({ children }: { children: ReactNode }) => <PaddleUBBProvider client={client}>{children}</PaddleUBBProvider>;

describe("useUBBRequest", () => {
  it("stays idle with a null key", () => {
    const fetcher = vi.fn(async () => 1);
    const { result } = renderHook(() => useUBBRequest(null, fetcher), { wrapper });
    expect(result.current.status).toBe("idle");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("drops the old key's data while the new key loads", async () => {
    const pending = deferred<string>();
    const fetcher = vi.fn<Fetcher<string>>(async () => "a");
    const { result, rerender } = renderHook(({ k }) => useUBBRequest(k, fetcher), { wrapper, initialProps: { k: "a" } });
    await waitFor(() => expect(result.current).toMatchObject({ status: "success", data: "a" }));

    fetcher.mockImplementationOnce(() => pending.promise);
    rerender({ k: "b" });
    expect(result.current).toMatchObject({ status: "loading", data: undefined });
  });

  it("ignores a response that lands after the key changed", async () => {
    const slow = deferred<string>();
    const fetcher = vi.fn<Fetcher<string>>(() => slow.promise);
    const { result, rerender } = renderHook(({ k }) => useUBBRequest(k, fetcher), { wrapper, initialProps: { k: "a" } });

    fetcher.mockImplementationOnce(async () => "b");
    rerender({ k: "b" });
    await waitFor(() => expect(result.current).toMatchObject({ status: "success", data: "b" }));
    expect(fetcher.mock.calls[0][1].aborted).toBe(true);

    await act(async () => slow.resolve("a"));
    expect(result.current).toMatchObject({ status: "success", data: "b" });
  });

  it("keeps the last good data when a refresh fails", async () => {
    const fetcher = vi.fn(async () => 1);
    const { result } = renderHook(() => useUBBRequest("k", fetcher), { wrapper });
    await waitFor(() => expect(result.current).toMatchObject({ status: "success", data: 1 }));

    fetcher.mockRejectedValueOnce(new Error("boom"));
    act(() => result.current.refresh());
    expect(result.current).toMatchObject({ status: "loading", data: 1 });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.data).toBe(1);
    expect(result.current.error?.message).toBe("boom");
  });

  it("skips the first fetch with initialData, even in StrictMode", () => {
    const fetcher = vi.fn(async () => 2);
    const { result } = renderHook(() => useUBBRequest("k", fetcher, { initialData: 1 }), { wrapper, reactStrictMode: true });
    expect(result.current).toMatchObject({ status: "success", data: 1 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fetches on refresh after initialData", async () => {
    const fetcher = vi.fn(async () => 2);
    const { result } = renderHook(() => useUBBRequest("k", fetcher, { initialData: 1 }), { wrapper });
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current).toMatchObject({ status: "success", data: 2 }));
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("fetches when it returns to the initial key", async () => {
    const fetcher = vi.fn<Fetcher<string>>(async () => "fresh");
    const { result, rerender } = renderHook(({ k }) => useUBBRequest(k, fetcher, { initialData: "initial" }), {
      wrapper,
      initialProps: { k: "a" },
    });
    rerender({ k: "b" });
    await waitFor(() => expect(result.current.status).toBe("success"));
    rerender({ k: "a" });
    await waitFor(() => expect(result.current).toMatchObject({ status: "success", data: "fresh" }));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
