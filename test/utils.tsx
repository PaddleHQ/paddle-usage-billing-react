import type { PaddleUBBClient, Wallet, WalletBalance } from "@paddle/usage-billing-js";
import { vi } from "vitest";

export function balance(id: string, used: number, remaining: number): WalletBalance {
  const amount = (n: number) => ({ total: String(n), subscription: String(n) });
  return {
    id,
    customerId: "ctm_1",
    usageBalanceUnitId: `ubu_${id}`,
    balance: { used: amount(used), remaining: amount(remaining), overage: { total: "0", startedAt: null } },
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
    unit: { id: `ubu_${id}`, name: "Tokens", unitName: "tokens", status: "active", createdAt: "", updatedAt: "" },
  };
}

export function wallet(...balances: WalletBalance[]): Wallet {
  return { customerId: "ctm_1", balances, fetchedAt: "2026-11-12T00:00:00Z" };
}

export function fakeClient(getWallet: () => Promise<Wallet>): PaddleUBBClient {
  return { getWallet: vi.fn(getWallet) };
}
