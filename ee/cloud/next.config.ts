import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  serverExternalPackages: ["postgres", "stripe", "@aws-sdk/client-s3"],
};

export default nextConfig;
