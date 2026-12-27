# ParkBid

Car parking reservations with React, Express and MongoDB. This is a local development build. Money is simulated in integer paise. There is no external payment gateway.

## Run on this Mac

1. Double-click **Start ParkBid.command** and leave its terminal open. Visit http://127.0.0.1:4000. Stop with Ctrl+C. The default launcher uses Atlas and Redis from server/.env. Sign in again after switching databases.
2. Use your saved demo credentials from the private backup. Use the driver email and password to sign in. For operator actions, use the owner email with the same password in another browser session. Keep this file private.
3. Select Central Garage, level 1, zone A. Choose a future half-hour start and 90 minutes. Check availability, select a space, hold and pay ₹75. The driver starts with ₹500. The ticket appears in Bookings. Cancel before arrival to restore the balance.
4. During a confirmed stay, paste the ticket into Gate as the owner to check in. Check out with the same ticket. Inventory shows the physical status of each space.

## Development

Use Node 22.24 or newer. Run from the root with Node and npm on PATH. On this Mac use `export PATH="$PWD/.node/bin:$PATH"` if needed.

```sh
npm --prefix server ci
npm --prefix client ci
npm --prefix client run build
npm --prefix server test
```

Express serves client/dist. Rebuild after edits or run `npm --prefix client run dev` with the API running for Vite live reload. The browser calls /api on the same origin. For a different environment, configure server/.env using .env.example with a random JWT_SECRET of 32+ characters and MONGODB_URI for a transaction-capable replica set or Atlas. Run `npm --prefix server run db:check` and `npm --prefix server start`.  A database ping alone does not test transactions.

- client/src/api holds the HTTP client. client/src/components contains driver and operator screens.
- server/src/routes validates requests and checks access. models defines collections and indexes. services holds pricing, booking and wallet operations.
- server/test/booking.test.js starts an isolated MongoDB process. Set MONGOD to the absolute mongod binary path if the cached Mac binary is unavailable. The test simulates arrival by moving a test booking start into the past.

## Booking API

Authenticate with a Bearer token. All paths below start with /api. Times are ISO timestamps with offsets. Requests use JSON.

| Method | Path                      | Inputs and effect                                                              |
| ------ | ------------------------- | ------------------------------------------------------------------------------ |
| GET    | /availability             | zoneId, start, end. Returns a preview with available spaces and pricePaise.    |
| POST   | /bookings                 | slotId, carId, start, end, pricePaise from the quote. Creates a hold.          |
| GET    | /bookings                 | Your bookings, states and issued ticket codes.                                 |
| POST   | /bookings/:id/confirm     | Debits the wallet once and issues a ticket. The booking ID identifies retries. |
| POST   | /bookings/:id/cancel      | Releases a hold or refunds a confirmed stay before arrival.                    |
| GET    | /wallet/transactions      | Credits, payments and refunds with the resulting balance.                      |
| POST   | /gate/entry or /gate/exit | ticket string. Restricted to that lot's owner or an administrator.             |

Regular bookings use 30-minute intervals up to 24 hours. The end is exclusive. Hourly rates round up to the next paise. Flat rates apply once. Holds reserve space for five minutes or until arrival, whichever comes first. Funds move only at confirmation. Unique indexes prevent simultaneous reservations for the same car ID or space. Expired holds are ignored before MongoDB's TTL cleanup runs. Confirmed entry requires a vacant active space during the stay. Exit releases occupancy and remaining allocations. A missed stay is shown as ended in the client. Premium zones are reserved for future auctions.

## Run the Postman demo

If available locally, import docs/ParkBid.postman_collection.json. Use a separate development database for this original tasks 1–17 collection. Run folders individually, in order. The collection saves JWTs, IDs and future dates automatically. Use a development database. Requests create persistent records.

1. Run folder 1 once. It creates owner@example.test and customer@example.test with the test password ParkBidTest123! Both initially have CUSTOMER privileges. For existing demo accounts skip registration.
2. In another terminal in server/ run `npm run role -- owner@example.test OWNER`. This local command changes only the registered account's role. Keep the API running.
3. Run folder 2. Expect A01 for 90 minutes at ₹50/hour to cost 7500 paise (₹75). Premium fixed-price lookup returns 409. A customer attempting to create a lot or credit a wallet gets 403. The initial wallet contains zero paise. On repeat runs skip Add car if it already exists, or run folder 4 first. Each run creates a new lot.
4. Optional demo funding only. Add `DEMO_CREDITS=true` to server/.env, restart the API and run `npm run role -- owner@example.test ADMIN` from server/. Run folder 3 once to add ₹100. Each repeat adds another ₹100. Restore OWNER with the command above, remove DEMO_CREDITS and restart. Roles are read from MongoDB on each request.
5. Optional folder 4 deletes only the test car. It leaves the parking inventory in place.

## Storage and cache

The default launcher reads MONGODB_URI and REDIS_URL from server/.env. Check /health for database and Redis status. Atlas stores all durable records, including bookings, time buckets, users and wallet history. The initial 21 local records were copied and verified. Local and cloud writes are independent.

Redis caches GET /api/lots for 30 seconds. A five-second lock coordinates concurrent cache fills. Creating or updating a lot invalidates the list. The X-ParkBid-Cache header reports HIT, MISS or BYPASS. If Redis is down the API can still query MongoDB directly. Availability and payments always use MongoDB. The configured redis:// endpoint has no transport encryption. Use a provider-supported rediss:// endpoint before production.

## Later work

BullMQ and premium auctions remain deferred.
