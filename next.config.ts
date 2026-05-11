import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  serverExternalPackages: ["pg", "pg-boss", "pino", "pino-pretty"],
  poweredByHeader: false,
  logging: {
    fetches: { fullUrl: false },
  },
};

export default config;
