/** Types for the shared bundle configuration in `bundle.mjs`. */

/** Specifiers the shell seeds into the client module table. */
export declare const PLATFORM_MODULES: readonly string[]

/**
 * Bundle the browser entry to CommonJS source without writing it.
 * @returns the bundled script body.
 */
export declare function buildClientScript(): Promise<string>

/**
 * Wrap a bundled script in the loader registration protocol.
 * @param script - the CommonJS body.
 * @param id - module-table id, which must be the package name.
 * @returns the file contents of `lib/client.js`.
 */
export declare function wrapClientBundle(script: string, id: string): string

/**
 * Build and write the browser half.
 * @param id - module-table id, which must be the package name.
 * @param outfile - path to write.
 * @returns when the file is written.
 */
export declare function writeClientBundle(id: string, outfile: string): Promise<void>
