const { connect, mongoose } = require("./db");
const { User } = require("./models");
async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !["OWNER", "CUSTOMER", "ADMIN"].includes(role)) {
    console.error("Usage: npm run role -- email ROLE");
    process.exitCode = 1;
    return;
  }
  await connect();
  const result = await User.updateOne(
    { email: email.toLowerCase() },
    { $set: { role } },
  );
  if (!result.matchedCount) throw new Error();
  console.log("Role updated");
}
main()
  .catch(() => {
    console.error("Check the database connection and registered email.");
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
