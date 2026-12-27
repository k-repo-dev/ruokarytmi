declare namespace Cloudflare {
  /** The Worker's bindings (`wrangler.jsonc`). */
  interface Env {
    /** Daily generation counters. */
    LIMITS: KVNamespace;
    /** Workers AI, for drafting and translating recipes. */
    AI: Ai;
    /** Salts the visitor ids. */
    VISITOR_SECRET: string;
  }
}

/** Vite's `import.meta.glob` (eager form), which Vite and Vitest provide; no vite/client types. */
interface ImportMeta {
  glob(pattern: string, options: { eager: true; import: "default" }): Record<string, unknown>;
}
