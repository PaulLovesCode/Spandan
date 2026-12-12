import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // pg-boss pulls in `pg`, which must not be bundled by Turbopack.
  serverExternalPackages: ['pg-boss', 'pg'],
}

export default nextConfig
