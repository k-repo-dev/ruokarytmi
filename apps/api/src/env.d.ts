declare namespace Cloudflare {
  /** The Worker's bindings (`wrangler.jsonc`). */
  interface Env {
    /** Daily generation counters. */
    LIMITS: KVNamespace;
    /** Salts the visitor ids. */
    VISITOR_SECRET: string;
  }
}
