import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
    console.log("API Base URL:", apiBaseUrl);

    if (!apiBaseUrl) {
      console.warn("NEXT_PUBLIC_API_URL not set; skipping /api rewrite.");
      return [];
    }

    const normalizedApiBase = apiBaseUrl.replace(/\/$/, "");
    // Derive the server origin (without /api path) for non-API proxying
    const serverOrigin = normalizedApiBase.replace(/\/api$/, "");

    return [
      {
        source: "/api/:path*",
        destination: `${normalizedApiBase}/:path*`, // Proxy to Backend
      },
      {
        source: "/media/:path*",
        destination: `${serverOrigin}/media/:path*`, // Proxy media assets to Backend
      },
    ];
  },
};

export default nextConfig;
