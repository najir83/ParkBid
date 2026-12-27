const { createClient } = require("redis");
const { randomUUID, createHash } = require("node:crypto");
const { setTimeout: wait } = require("node:timers/promises");
let client, prefix;
function start() {
  if (!process.env.REDIS_URL || process.env.NODE_ENV === "test" || client)
    return;
  try {
    const target = new URL(process.env.MONGODB_URI);
    prefix =
      "parkbid:{" +
      createHash("sha256")
        .update(target.host + "/parkbid")
        .digest("hex")
        .slice(0, 16) +
      "}:lots:";
    client = createClient({
      url: process.env.REDIS_URL,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 4000,
        reconnectStrategy: (n) => Math.min(30000, 500 * 2 ** Math.min(n, 6)),
      },
    });
    client.on("error", () => {});
    client.on("ready", () => console.log("Redis connected"));
    client.connect().catch(() => console.warn("Redis unavailable"));
  } catch {
    console.warn("Redis configuration unavailable");
  }
}
async function attempt(fn) {
  if (!client?.isReady) return;
  let timer;
  try {
    return await Promise.race([
      fn(),
      new Promise((resolve) => {
        timer = setTimeout(resolve, 800);
      }),
    ]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
async function status() {
  if (!client) return "disabled";
  return (await attempt(() => client.ping())) === "PONG"
    ? "connected"
    : "unavailable";
}
async function invalidate() {
  await attempt(() => client.del([prefix + "list", prefix + "loading"]));
}
async function lots(res, load) {
  const key = prefix + "list",
    lock = prefix + "loading";
  const read = () =>
    attempt(async () => {
      const value = await client.get(key);
      return value ? JSON.parse(value) : null;
    });
  let cached = await read();
  const token = randomUUID();
  let acquired;
  if (cached === null) {
    acquired = await attempt(() =>
      client.set(lock, token, { NX: true, EX: 5 }),
    );
    if (acquired === null) {
      // Give the current loader a chance to finish before querying Atlas independently.
      await wait(120);
      cached = await read();
    }
  }
  if (Array.isArray(cached)) {
    res.set("X-ParkBid-Cache", "HIT");
    return cached;
  }
  const rows = await load();
  if (acquired) {
    // Invalidation removes the lease too, preventing a late reader from restoring stale data.
    await attempt(() =>
      client.eval(
        "if redis.call('get',KEYS[1])==ARGV[1] then redis.call('set',KEYS[2],ARGV[2],'EX',30);redis.call('del',KEYS[1]);return 1 end return 0",
        { keys: [lock, key], arguments: [token, JSON.stringify(rows)] },
      ),
    );
  }
  res.set("X-ParkBid-Cache", acquired ? "MISS" : "BYPASS");
  return rows;
}
module.exports = { start, status, lots, invalidate };
