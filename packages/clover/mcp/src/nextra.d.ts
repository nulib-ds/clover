/*
 * Nextra, as this package's typecheck knows it. The engine reads the docs' menus
 * (`content/docs/_meta.ts`) as plain data, and those files take their type from Nextra,
 * whose own types bring Next's with them, and with Next's its changes to the globals
 * (`ProcessEnv`, `RequestInit`), which a server for Node should be checked without. The
 * root's typecheck holds the menus to Nextra's real type; here they are a record.
 */
export type MetaRecord = Record<string, unknown>;
