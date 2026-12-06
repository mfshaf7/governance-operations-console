import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  env: { NEXT_PUBLIC_CONSOLE_RELEASE: process.env.CONSOLE_BUILD_RELEASE ?? "" },
};

export default nextConfig;
