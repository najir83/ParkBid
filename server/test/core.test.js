const test = require("node:test");
const assert = require("node:assert/strict");
const { stay, price, candidates } = require("../src/services/core");
test("half-hour boundaries and duration", () => {
  assert.equal(stay("2030-01-01T09:30Z", "2030-01-01T11:00Z", 0).minutes, 90);
});
test("reject past, reversed and unaligned stays", () => {
  for (const args of [
    [0, 1800000, 1],
    [1800000, 0, 0],
    [0, 1200000, 0],
  ])
    assert.throws(() => stay(new Date(args[0]), new Date(args[1]), args[2]));
});
test("prorate hourly rates and round up fractional paise", () => {
  assert.equal(price({ pricing: "HOURLY", ratePaise: 101 }, 90), 152);
});
test("flat price stays fixed", () => {
  assert.equal(price({ pricing: "FLAT", ratePaise: 300 }, 90), 300);
});
test("skip unavailable slots and choose smallest natural code", () => {
  const slots = [10, 1, 2, 3].map((n) => ({
    code: "A" + n,
    _id: n,
    status: "ACTIVE",
  }));
  slots[3].status = "MAINTENANCE";
  assert.deepEqual(
    candidates(slots, new Set(["1"])).map((s) => s.code),
    ["A2", "A10"],
  );
});
