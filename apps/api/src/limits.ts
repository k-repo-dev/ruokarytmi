/** Generations one visitor may start per UTC day (R8). */
export const VISITOR_LIMIT = 5;
/** Workers AI is free up to 10,000 neurons a day; the guard stops short of it. */
export const NEURON_LIMIT = 9000;
/** Neurons per generation: at most 15 measured for a draft and its translation, doubled for a retry. */
export const NEURONS_PER_CALL = 30;

const TTL_SECONDS = 36 * 60 * 60;

/** The UTC day, which is also when the free KV and Workers AI quotas reset. */
const utcDay = (now: Date) => now.toISOString().slice(0, 10);

/**
 * An anonymous id for a visitor: SHA-256 of the IP, the UTC day and the secret, in hex. The same
 * IP gets another id the next day, and the id can't be traced to the IP without the secret.
 */
export async function visitorId(ip: string, secret: string, now: Date): Promise<string> {
  const data = new TextEncoder().encode(`${secret}|${utcDay(now)}|${ip}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const visitorKey = (id: string) => `visitor:${id}`;
export const neuronKey = (now: Date) => `neurons:${utcDay(now)}`;

export interface Generation {
  allowed: boolean;
  /** What the visitor has left today; null when the counters can't be used. */
  left: number | null;
}

async function readCount(kv: KVNamespace, key: string): Promise<number> {
  const count = Number((await kv.get(key)) ?? 0);
  if (!Number.isInteger(count)) throw new Error("a counter is not a number");
  return count;
}

/**
 * Counts one generation against the visitor's limit and the global neuron guard, before the AI
 * is called. Refuses without writing when either is used up, and also when KV or the secret
 * fails, so the free quota is never spent uncounted. KV is eventually consistent, so parallel
 * requests can go slightly over a limit.
 */
export async function takeGeneration(
  env: Cloudflare.Env,
  ip: string,
  now: Date,
): Promise<Generation> {
  try {
    if (!env.VISITOR_SECRET) throw new Error("VISITOR_SECRET is not set");
    const visitor = visitorKey(await visitorId(ip, env.VISITOR_SECRET, now));
    const global = neuronKey(now);
    const [used, neurons] = await Promise.all([
      readCount(env.LIMITS, visitor),
      readCount(env.LIMITS, global),
    ]);
    const left = Math.max(0, VISITOR_LIMIT - used);
    if (left === 0 || neurons + NEURONS_PER_CALL > NEURON_LIMIT) return { allowed: false, left };
    const options = { expirationTtl: TTL_SECONDS };
    await Promise.all([
      env.LIMITS.put(visitor, String(used + 1), options),
      env.LIMITS.put(global, String(neurons + NEURONS_PER_CALL), options),
    ]);
    return { allowed: true, left: left - 1 };
  } catch (error) {
    console.error("generation refused: the counters failed", error);
    return { allowed: false, left: null };
  }
}
