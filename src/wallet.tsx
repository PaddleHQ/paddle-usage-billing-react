"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  DEFAULT_NOTIFICATION_THRESHOLDS,
  getUsageNotification,
  type UsageNotificationData,
  type Wallet,
  type WalletBalance,
} from "@paddle/usage-billing-js";
import { useUBBRequest, type RequestStatus } from "./use-ubb-request.ts";

export interface PaddleWalletValue {
  wallet?: Wallet;
  balances: WalletBalance[];
  status: RequestStatus;
  error?: Error;
  refresh: () => void;
  getBalance: (usageBalanceUnitId: string) => WalletBalance | undefined;
  /** The notification to show now, or `null` (none, or dismissed). */
  notification: UsageNotificationData | null;
  dismissNotification: () => void;
}

export interface PaddleWalletProps {
  /** The wallet fetched on the server, in the same shape your wallet route returns, to skip the first client fetch. */
  initialWallet?: Wallet;
  /**
   * Overrides the notification derived from balances, e.g. one stored from a
   * `usage_balance.depleted` webhook. `null` turns notifications off.
   */
  notification?: UsageNotificationData | null;
  /** Used-percent thresholds that raise a notification when `notification` isn't passed. */
  notificationThresholds?: readonly number[];
  children: ReactNode | ((wallet: PaddleWalletValue) => ReactNode);
}

const NO_BALANCES: WalletBalance[] = [];

const PaddleWalletContext = createContext<PaddleWalletValue | null>(null);

/**
 * Loads the customer's usage balances once and shares them with every wallet
 * component underneath, so a balance badge and a balance card don't fetch separately.
 */
export function PaddleWallet({
  initialWallet,
  notification: notificationOverride,
  notificationThresholds = DEFAULT_NOTIFICATION_THRESHOLDS,
  children,
}: PaddleWalletProps) {
  const { data, status, error, refresh } = useUBBRequest(
    "wallet",
    (client, signal) => client.getWallet({ signal }),
    { initialData: initialWallet },
  );
  const balances = data?.balances ?? NO_BALANCES;
  const getBalance = useCallback(
    (unitId: string) => balances.find((b) => b.usageBalanceUnitId === unitId),
    [balances],
  );

  const thresholdsKey = notificationThresholds.join(",");
  const derived = useMemo(
    () => getUsageNotification(balances, thresholdsKey ? thresholdsKey.split(",").map(Number) : []),
    [balances, thresholdsKey],
  );
  const candidate = notificationOverride !== undefined ? notificationOverride : derived;
  const candidateId = candidate?.id ?? null;
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  // Forget a dismissal once its notification goes away, so next period's crossing of the same threshold shows again.
  if (dismissedId !== null && dismissedId !== candidateId) setDismissedId(null);
  const notification = candidate && candidate.id !== dismissedId ? candidate : null;
  const notificationId = notification?.id;
  const dismissNotification = useCallback(() => {
    if (notificationId) setDismissedId(notificationId);
  }, [notificationId]);

  const value = useMemo(
    () => ({ wallet: data, balances, status, error, refresh, getBalance, notification, dismissNotification }),
    [data, balances, status, error, refresh, getBalance, notification, dismissNotification],
  );
  return (
    <PaddleWalletContext.Provider value={value}>
      {typeof children === "function" ? children(value) : children}
    </PaddleWalletContext.Provider>
  );
}

export function useWallet(): PaddleWalletValue {
  const ctx = useContext(PaddleWalletContext);
  if (!ctx) throw new Error("useWallet must be used inside <PaddleWallet>");
  return ctx;
}

/** The balance for one usage balance unit, e.g. "API credits". */
export function useUsageBalance(usageBalanceUnitId: string): WalletBalance | undefined {
  return useWallet().getBalance(usageBalanceUnitId);
}

export interface WithPaddleWalletProps {
  wallet: PaddleWalletValue;
}

/**
 * Connects a presentational component (e.g. paddle-ui's UsageBalance) to the
 * nearest `<PaddleWallet>` by injecting a `wallet` prop.
 */
export function withPaddleWallet<P extends WithPaddleWalletProps>(Component: ComponentType<P>) {
  function WithPaddleWallet(props: Omit<P, keyof WithPaddleWalletProps>) {
    const wallet = useWallet();
    return <Component {...({ ...props, wallet } as P)} />;
  }
  WithPaddleWallet.displayName = `withPaddleWallet(${Component.displayName || Component.name || "Component"})`;
  return WithPaddleWallet;
}
