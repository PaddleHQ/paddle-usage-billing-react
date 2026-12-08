import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePaddleUBB } from "./context.tsx";

afterEach(() => vi.restoreAllMocks());

describe("usePaddleUBB", () => {
  it("needs a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => usePaddleUBB())).toThrow("usePaddleUBB must be used inside <PaddleUBBProvider>");
  });
});
