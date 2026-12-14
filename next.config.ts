import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // A second instance (e.g. the real-data demo) sets DIST_DIR so it builds into its
  // own folder and does not clash with the test instance's default `.next`.
  ...(process.env.DIST_DIR ? { distDir: process.env.DIST_DIR } : {}),
  // Parallel feature work: a sandbox build may skip the whole-project type check so
  // another team's in-progress file can't block it (each team still runs `tsc` on its
  // own files). Production/integration builds never set this.
  ...(process.env.NEXT_IGNORE_TS === "1" ? { typescript: { ignoreBuildErrors: true } } : {}),
};

export default nextConfig;
