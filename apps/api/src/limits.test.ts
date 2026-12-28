import { VISITOR_LIMIT } from "@ruokarytmi/core";
import { env } from "cloudflare:workers";
import { describe, expect, test, vi } from "vitest";
import {
  NEURON_LIMIT,
  neuronKey,
  NEURONS_PER_CALL,
  takeGeneration,
  visitorId,
  visitorKey,
} from "./limits";

/** A day of its own per test: the tests in a file share KV. */
const day = (n: number) => new Date(Date.UTC(2027, 0, n, 12));

describe("visitorId", () => {
  test("is the same for an IP all day and differs the next day", async () => {
    const id = await visitorId("192.0.2.1", "s", new Date("2027-01-04T00:00:00Z"));
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(await visitorId("192.0.2.1", "s", new Date("2027-01-04T23:59:59Z"))).toBe(id);
    expect(await visitorId("192.0.2.1", "s", new Date("2027-01-05T00:00:00Z"))).not.toBe(id);
  });

  test("differs by IP and by secret", async () => {
    const id = await visitorId("192.0.2.1", "s", day(4));
    expect(await visitorId("192.0.2.2", "s", day(4))).not.toBe(id);
    expect(await visitorId("192.0.2.1", "t", day(4))).not.toBe(id);
  });
});

describe("takeGeneration", () => {
  test("allows 5 a day, counting down, and refuses the 6th without counting it", async () => {
    const take = () => takeGeneration(env, "192.0.2.10", day(10));
    for (let left = VISITOR_LIMIT - 1; left >= 0; left--) {
      expect(await take()).toEqual({ allowed: true, left });
    }
    expect(await take()).toEqual({ allowed: false, left: 0 });
    expect(await env.LIMITS.get(neuronKey(day(10)))).toBe(String(5 * NEURONS_PER_CALL));
    expect(await takeGeneration(env, "192.0.2.11", day(10))).toEqual({ allowed: true, left: 4 });
    expect(await takeGeneration(env, "192.0.2.10", day(11))).toEqual({ allowed: true, left: 4 });
  });

  test("the guard allows the call that reaches the limit, then refuses everyone", async () => {
    await env.LIMITS.put(neuronKey(day(12)), String(NEURON_LIMIT - NEURONS_PER_CALL));
    expect((await takeGeneration(env, "192.0.2.12", day(12))).allowed).toBe(true);
    expect(await takeGeneration(env, "192.0.2.13", day(12))).toEqual({ allowed: false, left: 5 });
  });

  test("the counters expire after 36 hours and hold no IP", async () => {
    const put = vi.spyOn(env.LIMITS, "put");
    await takeGeneration(env, "192.0.2.14", day(14));
    const id = await visitorId("192.0.2.14", env.VISITOR_SECRET, day(14));
    expect(put.mock.calls).toEqual([
      [visitorKey(id), "1", { expirationTtl: 129_600 }],
      [neuronKey(day(14)), String(NEURONS_PER_CALL), { expirationTtl: 129_600 }],
    ]);
    put.mockRestore();
  });

  test("refuses when KV can't be read or written, a counter is broken or the secret is missing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const refused = { allowed: false, left: null };
    const kv = (get: () => Promise<string | null>, put: () => Promise<void>) =>
      ({ ...env, LIMITS: { get, put } }) as unknown as Cloudflare.Env;
    const fail = () => Promise.reject(new Error("KV is down"));
    const none = () => Promise.resolve(null);
    const done = () => Promise.resolve();
    expect(await takeGeneration(kv(fail, done), "192.0.2.15", day(15))).toEqual(refused);
    expect(await takeGeneration(kv(none, fail), "192.0.2.15", day(15))).toEqual(refused);
    const broken = kv(() => Promise.resolve("x"), done);
    expect(await takeGeneration(broken, "192.0.2.15", day(15))).toEqual(refused);
    const noSecret = { ...env, LIMITS: env.LIMITS, VISITOR_SECRET: "" };
    expect(await takeGeneration(noSecret, "192.0.2.15", day(15))).toEqual(refused);
    expect(JSON.stringify(log.mock.calls)).not.toContain("192.0.2.15");
    log.mockRestore();
  });
});
