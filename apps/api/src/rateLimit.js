/**
 * In-memory fixed-window rate limiter. Good for a single server process; with several
 * instances behind a load balancer, move the counters to Redis or the database.
 */
export function createRateLimiter() {
  const buckets = new Map();

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);
  }, 60_000);
  sweep.unref?.();

  return {
    /**
     * Count one hit for `key`. Returns { ok, retryAfter } where retryAfter is in seconds.
     */
    hit(key, { limit, windowMs }) {
      const now = Date.now();
      let b = buckets.get(key);
      if (!b || b.resetAt <= now) {
        b = { count: 0, resetAt: now + windowMs };
        buckets.set(key, b);
      }
      b.count += 1;
      if (b.count > limit) return { ok: false, retryAfter: Math.ceil((b.resetAt - now) / 1000) };
      return { ok: true, retryAfter: 0 };
    },
    reset(key) {
      buckets.delete(key);
    },
    clear() {
      buckets.clear();
    },
    stop() {
      clearInterval(sweep);
    },
  };
}
