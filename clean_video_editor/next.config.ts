import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: [
    "nanoframes",
    "playwright-core",
    "linkedom",
  ],
  turbopack: { root: process.cwd() + "/.." },
};
export default nextConfig;
