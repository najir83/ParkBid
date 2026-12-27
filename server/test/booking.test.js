const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const { randomUUID } = require("node:crypto");
const init = require("../scripts/replica");
test("booking lifecycle on disposable replica set", async (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/parkbid-");
  const port = 30000 + Math.floor(Math.random() * 15000);
  const mongo = spawn(
    process.env.MONGOD ||
      os.homedir() + "/.cache/mongodb-binaries/mongod-x64-darwin-7.0.14",
    [
      "--dbpath",
      dir,
      "--replSet",
      "parkbid",
      "--port",
      String(port),
      "--bind_ip",
      "127.0.0.1",
    ],
    { stdio: "ignore" },
  );
  const stopped = once(mongo, "exit");
  let server;
  const mongoose = require("mongoose");
  t.after(async () => {
    server?.close();
    await mongoose.disconnect();
    mongo.kill();
    await stopped;
    fs.rmSync(dir, { recursive: true });
  });
  await Promise.race([
    init(port),
    stopped.then(() => {
      throw Error("Mongo failed to start");
    }),
  ]);
  Object.assign(process.env, {
    JWT_SECRET: randomUUID(),
    MONGODB_URI: "mongodb://127.0.0.1:" + port,
    DEMO_CREDITS: "true",
    NODE_ENV: "test",
  });
  await require("../src/db").connect();
  server = require("../src/app").listen(0, "127.0.0.1");
  await once(server, "listening");
  const { User, Booking, Allocation } = require("../src/models");
  async function api(path, token, body, expected = 200) {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      },
    );
    const json = await r.json();
    if (expected === 0) return { status: r.status, ...json };
    assert.equal(r.status, expected, path + " " + json.error);
    return json.data;
  }
  async function account(name, role) {
    const credentials = {
      email: name + "@example.test",
      password: randomUUID(),
    };
    const user = await api(
      "auth/register",
      null,
      { name, ...credentials },
      201,
    );
    await User.updateOne({ _id: user.id }, { role });
    return (await api("auth/login", null, credentials)).token;
  }
  const owner = await account("owner", "OWNER"),
    customer = await account("customer", "CUSTOMER"),
    admin = await account("admin", "ADMIN");
  const userId = (await api("me", customer)).id;
  const carId = (
    await api("cars", customer, { registration: "KA1234", model: "City" }, 201)
  )._id;
  const lot = await api(
    "lots",
    owner,
    { name: "Central", address: "MG Road" },
    201,
  );
  const floor = await api(
    "lots/" + lot._id + "/floors",
    owner,
    { number: 1 },
    201,
  );
  const zone = await api(
    "floors/" + floor._id + "/zones",
    owner,
    { name: "A", pricing: "HOURLY", ratePaise: 5000 },
    201,
  );
  const slotId = (
    await api("zones/" + zone._id + "/slots", owner, { code: "A01" }, 201)
  )._id;
  const time = Math.ceil(Date.now() / 1800000) * 1800000 + 1800000;
  const start = new Date(time).toISOString(),
    end = new Date(time + 5400000).toISOString();
  const input = { slotId, carId, start, end, pricePaise: 7500 };
  const quote = () =>
    api(
      "availability?zoneId=" + zone._id + "&start=" + start + "&end=" + end,
      customer,
    );
  assert.equal((await quote()).pricePaise, 7500);
  const race = await Promise.all(
    [1, 2].map(() => api("bookings", customer, input, 0)),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await quote()).available.length, 0);
  const path = "bookings/" + race.find((r) => r.data).data._id;
  await api(path + "/confirm", owner, {}, 404);
  await api(path + "/confirm", customer, {}, 409);
  assert.equal((await api("wallet/transactions", customer)).length, 0);
  await api("wallet/credit", admin, { userId, amountPaise: 20000 });
  const pay = () => api(path + "/confirm", customer, {});
  const [a, b] = await Promise.all([pay(), pay()]);
  assert.equal(a.ticket, b.ticket);
  assert.equal((await api("wallet", customer)).availableBalance, 12500);
  await api("gate/entry", owner, { ticket: a.ticket }, 409);
  for (let i = 0; i < 2; i++) await api(path + "/cancel", customer, {});
  assert.equal((await api("wallet", customer)).availableBalance, 20000);
  assert.deepEqual(
    (await api("wallet/transactions", customer)).map((x) => x.type),
    ["REFUND", "PAYMENT", "CREDIT"],
  );
  const hold = () => api("bookings", customer, input, 201);
  const old = await hold();
  await Booking.updateOne({ _id: old._id }, { expiresAt: new Date(0) });
  await Allocation.updateMany(
    { bookingId: old._id },
    { expiresAt: new Date(0) },
  );
  assert.equal((await quote()).available.length, 1);
  await api("bookings/" + old._id + "/confirm", customer, {}, 409);
  const next = await hold();
  const { ticket } = await api(
    "bookings/" + next._id + "/confirm",
    customer,
    {},
  );
  await Booking.updateOne(
    { _id: next._id },
    { start: new Date(Date.now() - 1000) },
  );
  await api("gate/entry", customer, { ticket }, 403);
  await api("gate/entry", owner, { ticket });
  await api("gate/entry", owner, { ticket }, 409);
  await api("gate/exit", owner, { ticket });
  assert.equal((await api("bookings", customer))[0].status, "COMPLETED");
  assert.equal(await Allocation.countDocuments(), 0);
});
