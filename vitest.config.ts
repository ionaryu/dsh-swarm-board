/**
 * The browser half imports `react`, which the shell supplies at runtime through
 * the client module table and which this repository therefore does not install.
 * The unit tests resolve that specifier to a stand-in; nothing renders a panel.
 */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      react: fileURLToPath(new URL('./tests/react-stub.ts', import.meta.url)),
    },
  },
})
