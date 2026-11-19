import type { ErrorPayload } from "@paddle/usage-billing-js";

/** A failed customer auth token fetch, in the same shape as the embed's own errors. */
export function tokenError(err: unknown): ErrorPayload {
  return {
    code: "customer_auth_token_failed",
    message: `Couldn't get a customer auth token: ${err instanceof Error ? err.message : String(err)}`,
  };
}
