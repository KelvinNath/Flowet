import type { NextConfig } from "next";
import { apiPort } from "@flowlet/shared";

const port = process.env.API_PORT ?? String(apiPort);

const nextConfig: NextConfig = {
  transpilePackages: ["@flowlet/shared"],
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `http://127.0.0.1:${port}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
