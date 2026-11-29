/**
 * Build both published entry points from `src/`.
 *
 * - `lib/index.js` — the Host entry. The plugin holds no runtime import of any
 *   harness package: it talks to the host through the Cordis context it
 *   receives, so the bundle needs nothing external and stays independent of how
 *   a profile resolves `@deepseek-ai/*`.
 * - `lib/client.js` — the browser entry, wrapped in the client module system's
 *   registration protocol (`window.__ModuleLoader__.load({ id, factory })`).
 *   Its build options live in `scripts/bundle.mjs`, which the browser-half
 *   regression test reuses so the tested artifact is the published one.
 */
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { writeClientBundle } from './scripts/bundle.mjs'

const manifest = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'))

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

await writeClientBundle(manifest.name, 'lib/client.js')
console.log('built lib/index.js and lib/client.js')
