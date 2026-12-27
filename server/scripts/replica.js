const { MongoClient } = require("mongoose").mongo;
const { setTimeout: wait } = require("node:timers/promises");
async function initialize(port) {
  const client = new MongoClient(
    "mongodb://127.0.0.1:" + port + "/?directConnection=true",
    { serverSelectionTimeoutMS: 15000 },
  );
  try {
    const admin = client.db("admin");
    const hello = () => admin.command({ hello: 1 });
    if (!(await hello()).setName) {
      await admin.command({
        replSetInitiate: {
          _id: "parkbid",
          members: [{ _id: 0, host: "127.0.0.1:" + port }],
        },
      });
    }
    for (let i = 0; i < 100; i++) {
      if ((await hello()).isWritablePrimary) return;
      await wait(200);
    }
    throw Error("Local replica set has no primary");
  } finally {
    await client.close();
  }
}
if (require.main === module) initialize(27019);
module.exports = initialize;
