import type { NextConfig } from "next";

const serverUrl = process.env.PAYMENTS_SERVER_URL ?? "http://localhost:8092";

const nextConfig: NextConfig = {
  // stop next dev from writing an AGENTS.md here
  agentRules: false,
  experimental: { agentUpgrade: false },
  // the dev badge covers the sidebar's Log out button
  devIndicators: false,
  async rewrites() {
    // merchant servers can call /v1 on the dashboard's address
    return [
      { source: "/api/:path*", destination: `${serverUrl}/api/:path*` },
      { source: "/v1/:path*", destination: `${serverUrl}/v1/:path*` },
    ];
  },
};

export default nextConfig;
