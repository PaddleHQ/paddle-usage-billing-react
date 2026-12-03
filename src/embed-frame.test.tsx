import { act, render, screen, waitFor } from "@testing-library/react";
import { mountEmbed, type MountEmbedOptions } from "@paddle/usage-billing-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaddleUBBProvider, type PaddleUBBEmbedOptions } from "./context.tsx";
import { PaddleEmbedFrame, type PaddleEmbedFrameProps } from "./embed-frame.tsx";
import { fakeClient, wallet } from "../test/utils.tsx";

const destroy = vi.fn();
const send = vi.fn();
vi.mock("@paddle/usage-billing-js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@paddle/usage-billing-js")>()),
  mountEmbed: vi.fn(() => ({ iframe: document.createElement("iframe"), send, destroy })),
}));

const mount = vi.mocked(mountEmbed);
const lastMount = (): MountEmbedOptions => mount.mock.lastCall![1];

const okToken: PaddleUBBEmbedOptions["getCustomerAuthToken"] = async () => ({ customerAuthToken: "pca_1", expiresIn: 1800 });

function renderFrame(props: Partial<PaddleEmbedFrameProps> = {}, getCustomerAuthToken = okToken) {
  const embed: PaddleUBBEmbedOptions = { _baseUrl: "https://embed.example", getCustomerAuthToken, onError: vi.fn() };
  const result = render(
    <PaddleUBBProvider client={fakeClient(async () => wallet())} embed={embed}>
      <PaddleEmbedFrame
        page="billing"
        view="top-up"
        fallback={<p>Loading top-up</p>}
        renderError={(error) => <p role="alert">{error.code}</p>}
        {...props}
      />
    </PaddleUBBProvider>,
  );
  return { ...result, embed };
}

beforeEach(() => {
  mount.mockClear();
  destroy.mockClear();
  send.mockClear();
});

describe("PaddleEmbedFrame", () => {
  it("mounts the embed inline with the token, showing the fallback until it's ready", async () => {
    const onReady = vi.fn();
    renderFrame({ onReady });
    expect(screen.getByText("Loading top-up")).toBeTruthy();
    await waitFor(() => expect(mount).toHaveBeenCalledOnce());
    expect(lastMount()).toMatchObject({ page: "billing", view: "top-up", mode: "inline", customerAuthToken: "pca_1" });

    act(() => lastMount().onReady!());
    expect(screen.queryByText("Loading top-up")).toBeNull();
    expect(onReady).toHaveBeenCalledOnce();
  });

  it("shows renderError if the token can't be fetched, without mounting", async () => {
    const onError = vi.fn();
    renderFrame({ onError }, async () => {
      throw new Error("500");
    });
    expect((await screen.findByRole("alert")).textContent).toBe("customer_auth_token_failed");
    expect(mount).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: "customer_auth_token_failed" }));
  });

  it("shows renderError if the embed fails before it's ready", async () => {
    const { embed } = renderFrame();
    await waitFor(() => expect(mount).toHaveBeenCalled());
    act(() => lastMount().onError!({ code: "ready_timeout", message: "Too slow" }));
    expect(screen.getByRole("alert").textContent).toBe("ready_timeout");
    expect(embed.onError).toHaveBeenCalledWith({ code: "ready_timeout", message: "Too slow" });
  });

  it("leaves a ready embed to show its own errors", async () => {
    const onError = vi.fn();
    renderFrame({ onError });
    await waitFor(() => expect(mount).toHaveBeenCalled());
    act(() => lastMount().onReady!());
    act(() => lastMount().onError!({ code: "gateway_error", message: "No" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onError).toHaveBeenCalledWith({ code: "gateway_error", message: "No" });
  });

  it("holds initialHeight before the iframe exists, and lets it go once ready", async () => {
    const { container } = renderFrame({ initialHeight: 400 });
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.minHeight).toBe("400px");
    await waitFor(() => expect(mount).toHaveBeenCalled());
    act(() => lastMount().onReady!());
    expect(wrapper.style.minHeight).toBe("");
  });

  it("holds initialHeight for renderError when the token fails", async () => {
    const { container } = renderFrame({ initialHeight: 400 }, async () => {
      throw new Error("500");
    });
    await screen.findByRole("alert");
    expect((container.firstElementChild as HTMLElement).style.minHeight).toBe("400px");
  });

  it("keeps the embed across a new embed object, and sends a theme change instead of remounting", async () => {
    const frame = <PaddleEmbedFrame page="billing" />;
    const embed = (mode: "light" | "dark"): PaddleUBBEmbedOptions => ({
      _baseUrl: "https://embed.example",
      getCustomerAuthToken: okToken,
      theme: { mode },
    });
    const client = fakeClient(async () => wallet());
    const { rerender } = render(<PaddleUBBProvider client={client} embed={embed("light")}>{frame}</PaddleUBBProvider>);
    await waitFor(() => expect(mount).toHaveBeenCalledOnce());
    act(() => lastMount().onReady!());
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "paddle:theme", payload: { mode: "light" } }));

    rerender(<PaddleUBBProvider client={client} embed={embed("light")}>{frame}</PaddleUBBProvider>);
    rerender(<PaddleUBBProvider client={client} embed={embed("dark")}>{frame}</PaddleUBBProvider>);
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "paddle:theme", payload: { mode: "dark" } }));
    expect(mount).toHaveBeenCalledOnce();
    expect(destroy).not.toHaveBeenCalled();
  });

  it("removes the embed on unmount", async () => {
    const { unmount } = renderFrame();
    await waitFor(() => expect(mount).toHaveBeenCalled());
    unmount();
    expect(destroy).toHaveBeenCalledOnce();
  });

  it("says what's missing without the provider's embed option", () => {
    render(
      <PaddleUBBProvider client={fakeClient(async () => wallet())}>
        <PaddleEmbedFrame page="invoices" />
      </PaddleUBBProvider>,
    );
    expect(screen.getByText(/Set the `embed` option on PaddleUBBProvider/)).toBeTruthy();
  });
});
