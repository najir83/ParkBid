const { User, Transaction } = require("../models");
const { check } = require("./core");
async function transfer(session, userId, amountPaise, type, bookingId) {
  const limit =
    amountPaise < 0
      ? { $gte: -amountPaise }
      : { $lte: Number.MAX_SAFE_INTEGER - amountPaise };
  const user = await User.findOneAndUpdate(
    { _id: userId, availableBalance: limit },
    { $inc: { availableBalance: amountPaise } },
    { session, returnDocument: "after" },
  );
  check(
    user,
    409,
    amountPaise < 0 ? "Insufficient wallet balance" : "Wallet unavailable",
  );
  await new Transaction({
    userId,
    bookingId,
    type,
    amountPaise,
    balancePaise: user.availableBalance,
  }).save({ session });
  return user;
}
module.exports = transfer;
