import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@spendwise/shared",
    "@spendwise/types",
    "@spendwise/validation",
  ],
};

export default nextConfig;
