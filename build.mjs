/**
 * Build the published entry point from `src/`.
 *
 * The plugin holds no runtime import of any harness package: it talks to the
 * host through the Cordis context it receives, and builds its model-facing
 * messages as plain data. The bundle therefore needs nothing external, which
 * keeps it independent of how the profile resolves `@deepseek-ai/*` packages.
 * Those packages are dev/peer dependencies for type checking only.
 */
import { build } from 'esbuild'

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'lib/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
  external: ['@deepseek-ai/*'],
})
