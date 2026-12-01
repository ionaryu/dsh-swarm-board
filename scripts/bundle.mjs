/**
 * Bundle configuration shared by `build.mjs` and the browser-half regression
 * test, so the artifact the test loads is built exactly like the published one.
 *
 * The browser entry becomes CommonJS wrapped in the client module system's
 * registration protocol; React and the shared platform modules stay external
 * because the page's module table supplies them through the factory's
 * `require`.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { build } from 'esbuild'

/** Specifiers the shell seeds into the client module table. */
export const PLATFORM_MODULES = [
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

/**
 * Bundle the browser entry to CommonJS source without writing it.
 * @returns the bundled script body.
 */
export async function buildClientScript() {
  const result = await build({
    entryPoints: ['src/client/index.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'cjs',
    target: 'es2022',
    legalComments: 'none',
    // The vendored graph is JSX; the client bundle builds it with the automatic
    // runtime, which the shell's module table supplies as `react/jsx-runtime`.
    jsx: 'automatic',
    jsxImportSource: 'react',
    external: PLATFORM_MODULES,
  })
  const output = result.outputFiles?.[0]
  if (output === undefined) throw new Error('client bundle produced no output')
  return output.text
}

/**
 * Wrap a bundled script in the loader registration protocol.
 * @param script - the CommonJS body.
 * @param id - module-table id, which must be the package name.
 * @returns the file contents of `lib/client.js`.
 */
export function wrapClientBundle(script, id) {
  const body = script
    .split('\n')
    .map(line => (line === '' ? line : `\t\t${line}`))
    .join('\n')
  return `window.__ModuleLoader__.load({
\tid: ${JSON.stringify(id)},
\tfactory: (require) => {
\t\tvar module = { exports: {} }
\t\tvar exports = module.exports
${body}
\t\treturn module.exports
\t}
})
`
}

/**
 * Build and write the browser half.
 * @param id - module-table id, which must be the package name.
 * @param outfile - path to write.
 * @returns when the file is written.
 */
export async function writeClientBundle(id, outfile) {
  const contents = wrapClientBundle(await buildClientScript(), id)
  await mkdir(dirname(outfile), { recursive: true })
  await writeFile(outfile, contents)
}
