/** Vite's `import.meta.glob` (eager form), which Vite and Vitest provide; no vite/client types. */
interface ImportMeta {
  glob(pattern: string, options: { eager: true; import: "default" }): Record<string, unknown>;
}
