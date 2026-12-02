import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["postgres", "stripe", "@aws-sdk/client-s3"],
};

export default nextConfig;
