/** Packs the server and everything it needs into one file, so the Docker image has no node_modules. */
import { build } from 'esbuild';

await build({
  entryPoints: ['server.ts'],
  outfile: 'build/server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  minifySyntax: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  // Development only, or optional speed-ups for ws that it can do without.
  external: ['vite', 'bufferutil', 'utf-8-validate'],
  banner: { js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);" },
  logLevel: 'info',
});
