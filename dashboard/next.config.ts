import type { NextConfig } from "next";

const serverUrl = process.env.PAYMENTS_SERVER_URL ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  // Otherwise next dev writes an AGENTS.md into this folder, and puts it back each run
  agentRules: false,
  experimental: { agentUpgrade: false },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${serverUrl}/api/:path*` }];
  },
};

export default nextConfig;
