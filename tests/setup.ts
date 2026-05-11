import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Make env predictable in unit tests. No mock-mode toggle — tests inject
// stub clients via the source factories instead.
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.BETTER_AUTH_SECRET = "test_secret_test_secret_test_secret_test";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.APP_BASE_URL = "http://localhost:3000";
process.env.DATABASE_URL = "postgresql://user:pass@localhost/test";
process.env.CRON_SECRET = "test_cron_secret_test_cron_secret";

// Ensure global fetch exists in jsdom.
if (typeof global.fetch === "undefined") {
  global.fetch = vi.fn();
}
