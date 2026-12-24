import type { NextConfig } from "next";
const config: NextConfig = {
  deploymentId: process.env.DEPLOYMENT_VERSION,
  output: "standalone", poweredByHeader: false, devIndicators: false,
  redirects() {
    // Keep links in previously delivered routine reminders working.
    return [{ source: "/", has: [{ type: "query", key: "routine" }], destination: "/routines/guide", permanent: false }];
  },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] }];
  },
};
export default config;
