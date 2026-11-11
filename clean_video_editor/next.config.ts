import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: [
    "@hyperframes/core",
    "@hyperframes/parsers",
    "@hyperframes/lint",
    "@hyperframes/studio-server",
    "linkedom",
    "esbuild",
  ],
  turbopack: { root: process.cwd() + "/.." },
};
export default nextConfig;
