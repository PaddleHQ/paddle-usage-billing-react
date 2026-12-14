import { act, render, screen, waitFor } from "@testing-library/react";
import type { Wallet } from "@paddle/usage-billing-js";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { PaddleUBBProvider, usePaddleUBB } from "./context.tsx";
import { balance, fakeClient, wallet } from "../test/utils.tsx";
import { PaddleWallet, useUsageBalance, useWallet, withPaddleWallet, type WithPaddleWalletProps } from "./wallet.tsx";

type Seen = { wallet: ReturnType<typeof useWallet>; ubb: ReturnType<typeof usePaddleUBB> };
// What the last render saw, recorded after it commits, so tests can call refresh and friends.
const latest = {} as Seen;
function Probe() {
  const seen: Seen = { wallet: useWallet(), ubb: usePaddleUBB() };
  const tokens = useUsageBalance("ubu_a");
  useEffect(() => {
    Object.assign(latest, seen);
  });
  return (
    <p>
      {seen.wallet.status} {seen.wallet.balances.length} {tokens?.balance.used.total ?? "-"}{" "}
      {seen.wallet.notification?.id ?? "no-notification"}
    </p>
  );
}

function renderWallet(getWallet: () => Promise<Wallet>, props: Partial<Parameters<typeof PaddleWallet>[0]> = {}) {
  const client = fakeClient(getWallet);
  render(
    <PaddleUBBProvider client={client}>
      <PaddleWallet {...props}>
        <Probe />
      </PaddleWallet>
    </PaddleUBBProvider>,
  );
  return client;
}

describe("PaddleWallet", () => {
  it("loads the balances", async () => {
    const client = renderWallet(async () => wallet(balance("a", 25, 75)));
    expect(screen.getByText(/^loading 0/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText("success 1 25 no-notification")).toBeTruthy());
    expect(client.getWallet).toHaveBeenCalledOnce();
  });

  it("fetches once for every consumer underneath", async () => {
    const client = fakeClient(async () => wallet(balance("a", 25, 75)));
    function Remaining() {
      return <span>remaining {useUsageBalance("ubu_a")?.balance.remaining.total ?? "-"}</span>;
    }
    render(
      <PaddleUBBProvider client={client}>
        <PaddleWallet>
          <Probe />
          <Remaining />
        </PaddleWallet>
      </PaddleUBBProvider>,
    );
    await waitFor(() => expect(screen.getByText("remaining 75")).toBeTruthy());
    expect(screen.getByText("success 1 25 no-notification")).toBeTruthy();
    expect(client.getWallet).toHaveBeenCalledOnce();
  });

  it("has no balance for an unknown unit", async () => {
    renderWallet(async () => wallet(balance("b", 25, 75)));
    await waitFor(() => expect(screen.getByText("success 1 - no-notification")).toBeTruthy());
  });

  it("reports a failed load", async () => {
    renderWallet(async () => {
      throw new Error("Could not load usage balances");
    });
    await waitFor(() => expect(screen.getByText(/^error 0/)).toBeTruthy());
    expect(latest.wallet.error?.message).toBe("Could not load usage balances");
  });

  it("skips the first fetch with a wallet from the server", () => {
    const client = renderWallet(async () => wallet(), { initialWallet: wallet(balance("a", 10, 90)) });
    expect(screen.getByText("success 1 10 no-notification")).toBeTruthy();
    expect(client.getWallet).not.toHaveBeenCalled();
  });

  it("refetches when the provider is invalidated", async () => {
    let used = 10;
    const client = renderWallet(async () => wallet(balance("a", used, 100 - used)));
    await waitFor(() => expect(screen.getByText("success 1 10 no-notification")).toBeTruthy());
    used = 40;
    act(() => latest.ubb.invalidate());
    await waitFor(() => expect(screen.getByText("success 1 40 no-notification")).toBeTruthy());
    expect(client.getWallet).toHaveBeenCalledTimes(2);
  });

  it("raises a notification past a threshold, until it's dismissed", async () => {
    renderWallet(async () => wallet(balance("a", 96, 4)));
    await waitFor(() => expect(screen.getByText("success 1 96 a:95")).toBeTruthy());
    act(() => latest.wallet.dismissNotification());
    expect(screen.getByText("success 1 96 no-notification")).toBeTruthy();
  });

  it("shows a dismissed threshold again once usage drops below it", async () => {
    let used = 85;
    renderWallet(async () => wallet(balance("a", used, 100 - used)));
    await waitFor(() => expect(screen.getByText("success 1 85 a:80")).toBeTruthy());
    act(() => latest.wallet.dismissNotification());
    expect(screen.getByText("success 1 85 no-notification")).toBeTruthy();

    used = 5;
    act(() => latest.wallet.refresh());
    await waitFor(() => expect(screen.getByText("success 1 5 no-notification")).toBeTruthy());
    used = 85;
    act(() => latest.wallet.refresh());
    await waitFor(() => expect(screen.getByText("success 1 85 a:80")).toBeTruthy());
  });

  it("raises notifications at custom thresholds", async () => {
    renderWallet(async () => wallet(balance("a", 50, 50)), { notificationThresholds: [50] });
    await waitFor(() => expect(screen.getByText("success 1 50 a:50")).toBeTruthy());
  });

  it("shows a notification passed in, such as one from a webhook", async () => {
    const fromWebhook = {
      id: "webhook",
      level: "critical" as const,
      usageBalanceId: "a",
      usageBalanceUnitId: "ubu_a",
      usedPercent: 100,
      used: 100,
      remaining: 0,
      allowance: 100,
      unitName: "tokens",
    };
    renderWallet(async () => wallet(balance("a", 10, 90)), { notification: fromWebhook });
    await waitFor(() => expect(screen.getByText("success 1 10 webhook")).toBeTruthy());
  });

  it("turns notifications off with null", async () => {
    renderWallet(async () => wallet(balance("a", 96, 4)), { notification: null });
    await waitFor(() => expect(screen.getByText("success 1 96 no-notification")).toBeTruthy());
  });

  it("injects the wallet with withPaddleWallet", async () => {
    function Card({ wallet, label }: WithPaddleWalletProps & { label: string }) {
      return (
        <span>
          {label} {wallet.status}
        </span>
      );
    }
    const Connected = withPaddleWallet(Card);
    expect(Connected.displayName).toBe("withPaddleWallet(Card)");
    render(
      <PaddleUBBProvider client={fakeClient(async () => wallet())}>
        <PaddleWallet>
          <Connected label="credits" />
        </PaddleWallet>
      </PaddleUBBProvider>,
    );
    await waitFor(() => expect(screen.getByText("credits success")).toBeTruthy());
  });

  it("names an anonymous component in withPaddleWallet", () => {
    expect(withPaddleWallet(() => null).displayName).toBe("withPaddleWallet(Component)");
  });

  it("needs a PaddleWallet around useWallet", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <PaddleUBBProvider client={fakeClient(async () => wallet())}>
          <Probe />
        </PaddleUBBProvider>,
      ),
    ).toThrow("useWallet must be used inside <PaddleWallet>");
  });
});
