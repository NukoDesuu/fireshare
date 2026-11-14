import { defineConfig, transformWithEsbuild } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    {
      name: 'treat-js-files-as-jsx',
      async transform(code, id) {
        if (!id.match(/src\/.*\.js$/)) return null
        return transformWithEsbuild(code, id, { loader: 'jsx' })
      },
    },
    react(),
  ],
  build: {
    outDir: 'build',
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    // nuko-build: fail loudly if 3000 is taken (usually an orphaned dev server)
    // instead of silently wandering to another port and breaking the API proxy.
    strictPort: true,
    proxy: {
      // nuko-build: use 127.0.0.1, not `localhost`. On Windows `localhost`
      // resolves to both ::1 and 127.0.0.1; the backend binds IPv4 only, so
      // the ::1 attempt fails and (with many virtual adapters) throws ENOBUFS.
      //
      // /api/admin/stream is Server-Sent Events (long-lived) — needs its own
      // rule with timeout:0 so the proxy doesn't drop it after the default 2 min.
      '/api/admin/stream': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        timeout: 0,
        proxyTimeout: 0,
      },
      '/api': 'http://127.0.0.1:3001',
      '^/w/': 'http://127.0.0.1:3001',
      '^/i/': 'http://127.0.0.1:3001',
      '^/u/': 'http://127.0.0.1:3001',
    },
  },
  optimizeDeps: {
    esbuildOptions: {
      loader: {
        '.js': 'jsx',
      },
    },
  },
  define: {
    'import.meta.env.VITE_VERSION': JSON.stringify(process.env.npm_package_version),
    'import.meta.env.VITE_NAME': JSON.stringify(process.env.npm_package_name),
    // nuko-build: `git describe` string injected by the Dockerfile/CI; falls back
    // to 'dev' for a plain `npm run build` outside the image build.
    'import.meta.env.VITE_NUKO_VERSION': JSON.stringify(process.env.VITE_NUKO_VERSION || 'dev'),
  },
})
