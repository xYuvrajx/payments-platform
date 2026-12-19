import type { NextConfig } from "next";

const serverUrl = process.env.PAYMENTS_SERVER_URL ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  // Otherwise next dev writes an AGENTS.md into this folder, and puts it back each run
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Its corner badge sits on top of the sidebar's Log out
  devIndicators: false,
  async rewrites() {
    // /v1 too, so a merchant's server can use the dashboard's address
    return [
      { source: "/api/:path*", destination: `${serverUrl}/api/:path*` },
      { source: "/v1/:path*", destination: `${serverUrl}/v1/:path*` },
    ];
  },
};

export default nextConfig;
