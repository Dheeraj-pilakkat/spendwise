import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  transpilePackages: [
    "@spendwise/shared",
    "@spendwise/types",
    "@spendwise/validation",
  ],
};

export default nextConfig;
