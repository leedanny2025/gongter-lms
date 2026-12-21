import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: '/admin/director-reports', destination: '/admin/reports/director', permanent: false }];
  },
};

export default nextConfig;
