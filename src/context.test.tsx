import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { openEmbedDialog, type OpenEmbedDialogOptions } from "@paddle/usage-billing-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaddleUBBProvider, usePaddleUBB, type PaddleUBBEmbedOptions } from "./context.tsx";
import { fakeClient, wallet } from "../test/utils.tsx";

vi.mock("@paddle/usage-billing-js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@paddle/usage-billing-js")>()),
  openEmbedDialog: vi.fn(() => ({ send: vi.fn(), destroy: vi.fn() })),
}));

const openDialog = vi.mocked(openEmbedDialog);
const lastDialog = (): OpenEmbedDialogOptions => openDialog.mock.lastCall![0];

// What the last render saw, recorded after it commits, so tests can call openEmbed and friends.
const probe: { current: ReturnType<typeof usePaddleUBB> | null } = { current: null };
function Probe() {
  const ubb = usePaddleUBB();
  useEffect(() => {
    probe.current = ubb;
  });
  return (
    <p>
      {ubb.embedStatus} {ubb.embedView ?? "-"} {ubb.embedError?.code ?? ""}
    </p>
  );
}
const latest = new Proxy({} as ReturnType<typeof usePaddleUBB>, { get: (_, key) => Reflect.get(probe.current!, key) });

function renderProvider(embed: PaddleUBBEmbedOptions | undefined) {
  return render(
    <PaddleUBBProvider client={fakeClient(async () => wallet())} embed={embed}>
      <Probe />
    </PaddleUBBProvider>,
  );
}

function embedWith(getCustomerAuthToken: PaddleUBBEmbedOptions["getCustomerAuthToken"]): PaddleUBBEmbedOptions {
  return { _baseUrl: "https://embed.example", getCustomerAuthToken: vi.fn(getCustomerAuthToken), onError: vi.fn() };
}

beforeEach(() => openDialog.mockClear());
afterEach(() => vi.restoreAllMocks());

describe("usePaddleUBB", () => {
  it("needs a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => usePaddleUBB())).toThrow("usePaddleUBB must be used inside <PaddleUBBProvider>");
  });
});

describe("openEmbed", () => {
  it("goes authorizing → loading → open → closed", async () => {
    const embed = embedWith(async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 }));
    renderProvider(embed);
    expect(screen.getByText("closed -")).toBeTruthy();

    act(() => latest.openEmbed("top-up"));
    expect(screen.getByText("authorizing top-up")).toBeTruthy();

    await waitFor(() => expect(screen.getByText("loading top-up")).toBeTruthy());
    expect(lastDialog()).toMatchObject({ view: "top-up", customerAuthToken: "pca_1", _baseUrl: "https://embed.example" });

    act(() => lastDialog().onReady!());
    expect(screen.getByText("open top-up")).toBeTruthy();

    act(() => lastDialog().onClose!());
    expect(screen.getByText("closed -")).toBeTruthy();
  });

  it("ignores a second open of the view that's already opening", async () => {
    renderProvider(embedWith(async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 })));
    act(() => latest.openEmbed("top-up"));
    act(() => latest.openEmbed("top-up"));
    await waitFor(() => expect(openDialog).toHaveBeenCalledOnce());
  });

  it("warns and does nothing without the embed option", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderProvider(undefined);
    act(() => latest.openEmbed());
    expect(screen.getByText("closed -")).toBeTruthy();
    expect(warn).toHaveBeenCalled();
  });

  it("refreshes wallet reads when the embed reports a change", async () => {
    renderProvider(embedWith(async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 })));
    act(() => latest.openEmbed());
    await waitFor(() => expect(openDialog).toHaveBeenCalled());
    const before = latest.revision;
    act(() => lastDialog().onUpdated!({ reason: "top-up" }));
    expect(latest.revision).toBe(before + 1);
  });
});

describe("a new embed object", () => {
  it("keeps the open dialog, calls the newest callbacks, and sends a theme change", async () => {
    const client = fakeClient(async () => wallet());
    const embed = (mode: "light" | "dark", onError = vi.fn()): PaddleUBBEmbedOptions => ({
      _baseUrl: "https://embed.example",
      getCustomerAuthToken: async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 }),
      theme: { mode },
      onError,
    });
    const { rerender } = render(
      <PaddleUBBProvider client={client} embed={embed("light")}>
        <Probe />
      </PaddleUBBProvider>,
    );
    act(() => latest.openEmbed());
    await waitFor(() => expect(openDialog).toHaveBeenCalledOnce());
    const dialog = openDialog.mock.results[0].value as { send: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
    act(() => lastDialog().onReady!());
    expect(dialog.send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "paddle:theme", payload: { mode: "light" } }));

    const newestOnError = vi.fn();
    rerender(
      <PaddleUBBProvider client={client} embed={embed("dark", newestOnError)}>
        <Probe />
      </PaddleUBBProvider>,
    );
    expect(dialog.send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "paddle:theme", payload: { mode: "dark" } }));
    act(() => lastDialog().onError!({ code: "gateway_error", message: "No" }));
    expect(newestOnError).toHaveBeenCalledOnce();
    expect(openDialog).toHaveBeenCalledOnce();
    expect(dialog.destroy).not.toHaveBeenCalled();
    expect(screen.getByText("open billing")).toBeTruthy();
  });
});

describe("the customer auth token", () => {
  async function openAndClose() {
    act(() => latest.openEmbed());
    await waitFor(() => expect(screen.getByText("loading billing")).toBeTruthy());
    act(() => lastDialog().onClose!());
  }

  it("isn't fetched until billing opens, then is reused", async () => {
    const embed = embedWith(async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 }));
    renderProvider(embed);
    expect(embed.getCustomerAuthToken).not.toHaveBeenCalled();
    await openAndClose();
    await openAndClose();
    expect(embed.getCustomerAuthToken).toHaveBeenCalledOnce();
    expect(lastDialog().customerAuthToken).toBe("pca_1");
  });

  it("is fetched again once less than 5 minutes are left", async () => {
    let n = 0;
    const embed = embedWith(async () => ({ customerAuthToken: `pca_${++n}`, expiresIn: 240 }));
    renderProvider(embed);
    await openAndClose();
    await openAndClose();
    expect(embed.getCustomerAuthToken).toHaveBeenCalledTimes(2);
    expect(lastDialog().customerAuthToken).toBe("pca_2");
  });

  it("fails the open without showing anything, then retries on the next open", async () => {
    let fail = true;
    const embed = embedWith(async () => {
      if (fail) throw new Error("500");
      return { customerAuthToken: "pca_ok", expiresIn: 1800 };
    });
    renderProvider(embed);

    act(() => latest.openEmbed("top-up"));
    await waitFor(() => expect(screen.getByText("error top-up customer_auth_token_failed")).toBeTruthy());
    expect(openDialog).not.toHaveBeenCalled();
    expect(embed.onError).toHaveBeenCalledWith(expect.objectContaining({ code: "customer_auth_token_failed" }));

    fail = false;
    act(() => latest.openEmbed("top-up"));
    await waitFor(() => expect(screen.getByText("loading top-up")).toBeTruthy());
    expect(lastDialog().customerAuthToken).toBe("pca_ok");
  });
});

describe("embed errors", () => {
  it("end the attempt before the dialog is open", async () => {
    renderProvider(embedWith(async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 })));
    act(() => latest.openEmbed());
    await waitFor(() => expect(openDialog).toHaveBeenCalled());
    act(() => lastDialog().onError!({ code: "ready_timeout", message: "Too slow" }));
    expect(screen.getByText("error billing ready_timeout")).toBeTruthy();
  });

  it("leave an open dialog open, and still reach onError", async () => {
    const embed = embedWith(async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 }));
    renderProvider(embed);
    act(() => latest.openEmbed());
    await waitFor(() => expect(openDialog).toHaveBeenCalled());
    act(() => lastDialog().onReady!());
    act(() => lastDialog().onError!({ code: "gateway_error", message: "No" }));
    expect(screen.getByText("open billing")).toBeTruthy();
    expect(embed.onError).toHaveBeenCalledWith({ code: "gateway_error", message: "No" });
  });
});
