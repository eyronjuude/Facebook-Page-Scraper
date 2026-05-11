import { describe, expect, it } from "vitest";
import {
  AppError,
  ExternalAuthError,
  ExternalRateLimitError,
  describeError,
  isAppError,
} from "@/lib/errors";

describe("error classes", () => {
  it("AppError carries code + meta", () => {
    const err = new AppError("VALIDATION", "bad input", { meta: { field: "email" } });
    expect(err.code).toBe("VALIDATION");
    expect(err.meta?.field).toBe("email");
    expect(isAppError(err)).toBe(true);
  });

  it("ExternalRateLimitError captures retryAfterMs", () => {
    const err = new ExternalRateLimitError("slow down", { retryAfterMs: 5000 });
    expect(err.code).toBe("EXTERNAL_RATE_LIMIT");
    expect(err.retryAfterMs).toBe(5000);
  });

  it("describeError never leaks unknown errors", () => {
    const desc = describeError(new Error("internal secret context"));
    expect(desc.code).toBe("UNKNOWN");
    expect(desc.message).not.toContain("secret");
  });

  it("describeError surfaces AppError code + message", () => {
    const desc = describeError(new ExternalAuthError("nope"));
    expect(desc.code).toBe("EXTERNAL_AUTH");
    expect(desc.message).toBe("nope");
  });
});
