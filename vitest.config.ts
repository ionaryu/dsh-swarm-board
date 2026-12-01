/**
 * The browser half imports `react`, which the shell supplies at runtime through
 * the client module table. Unit tests resolve that specifier, and the automatic
 * JSX runtime the vendored graph compiles to, to a stand-in; nothing renders a
 * panel to the DOM here.
 */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: [
      { find: /^react\/jsx(-dev)?-runtime$/, replacement: fileURLToPath(new URL('./tests/jsx-runtime-stub.ts', import.meta.url)) },
      { find: /^react$/, replacement: fileURLToPath(new URL('./tests/react-stub.ts', import.meta.url)) },
    ],
  },
  esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
  ssr: { noExternal: ['react'] },
  test: { server: { deps: { inline: ['react'] } } },
})
