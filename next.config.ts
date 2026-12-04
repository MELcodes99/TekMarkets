import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Hide the Next.js dev badge in the corner while running locally.
  devIndicators: false,
};

export default nextConfig;
