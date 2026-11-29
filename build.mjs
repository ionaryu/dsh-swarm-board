/**
 * Build both published entry points from `src/`.
 *
 * - `lib/index.js` — the Host entry. The plugin holds no runtime import of any
 *   harness package: it talks to the host through the Cordis context it
 *   receives, so the bundle needs nothing external and stays independent of how
 *   a profile resolves `@deepseek-ai/*`.
 * - `lib/client.js` — the browser entry, wrapped in the client module system's
 *   registration protocol (`window.__ModuleLoader__.load({ id, factory })`).
 *   React and the shared platform modules are left to the module table, whose
 *   `require` the factory receives, so the page shares one React instance and
 *   the bundle carries no harness code either.
 */
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const manifest = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'))

/**
 * Specifiers the shell seeds into the client module table; a bundle must
 * `require` these instead of bundling its own copy.
 */
const PLATFORM_MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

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

const client = await build({
  entryPoints: ['src/client/index.ts'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  legalComments: 'none',
  external: PLATFORM_MODULES,
})

const body = client.outputFiles[0].text
  .split('\n')
  .map(line => (line === '' ? line : `\t\t${line}`))
  .join('\n')

const bundle = `window.__ModuleLoader__.load({
\tid: ${JSON.stringify(manifest.name)},
\tfactory: (require) => {
\t\tvar module = { exports: {} }
\t\tvar exports = module.exports
${body}
\t\treturn module.exports
\t}
})
`

await mkdir('lib', { recursive: true })
await writeFile('lib/client.js', bundle)
console.log('built lib/index.js and lib/client.js')
