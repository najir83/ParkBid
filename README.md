# ParkBid

**Reserve a parking space, pay from a demo wallet and check in with a digital ticket.** ParkBid connects drivers and parking operators in one web app. Drivers choose a car, a time and a specific space. Operators manage the garage and validate tickets at the gate.

[Walkthrough](#a-90-minute-stay) · [Roles](#roles-and-permissions) · [Setup](#run-locally) · [Demo](#try-a-complete-booking) · [API](#api-reference) · [Tests](#testing)

![ParkBid showing Central Garage, a 90-minute stay, available spaces and a ₹75 quote](screenshots/parking.png)

*The screenshots show the React app with fictional data. ParkBid supports fixed-price car reservations. Wallet credits simulate money, and premium auctions are planned.*

## A 90-minute stay

1. **Register a car.** Open **Garage**, enter the registration and model, then save. Drivers can also edit their profile here.
2. **Get a quote.** In **Find parking**, choose a lot, floor, regular zone, arrival time and duration. ParkBid suggests the first available space in natural order. You can choose another one. Checking availability leaves the space free for others.
3. **Hold the space.** Select a car and click **Hold space**. The countdown runs for up to five minutes, ending sooner if the stay starts. No money moves during the hold.
4. **Pay and get a ticket.** At ₹50 per hour, 90 minutes costs ₹75. Confirming takes a ₹500 wallet to ₹425 and creates a gate ticket. Cancelling before arrival returns the full ₹75.
5. **Check in and out.** An operator enters the ticket code during the booking window. Check-in marks the space occupied. Check-out marks it vacant, completes the stay and releases the remaining time.

| Bookings | Wallet |
| --- | --- |
| ![A confirmed ticket beside an unpaid hold with a countdown](screenshots/bookings.png) | ![Wallet balance and itemized credit and payment history](screenshots/wallet.png) |
| Drivers can pay, release a hold or cancel before arrival. | Each entry records the amount and the balance after the transaction. |

## Roles and permissions

Everyone uses the same sign-in page. Registration creates a **CUSTOMER** account. The server checks the current role and resource ownership on authenticated requests.

| Action | Customer | Owner | Admin |
| --- | :---: | :---: | :---: |
| Manage personal profile and cars | Yes | Yes | Yes |
| Reserve, pay and cancel personal bookings | Yes | Yes | Yes |
| View personal tickets and wallet history | Yes | Yes | Yes |
| Create parking lots | — | Yes | Yes |
| Edit lots, floors, zones, rates and spaces | — | Own lots | All lots |
| Check vehicles in and out | — | Own lots | All lots |
| Issue development wallet credits through the API | — | — | When enabled |

Owners and admins share the **Inventory** and **Gate** screens. Role assignment is a server-side command. The admin role does not expose a dashboard for browsing other users’ wallets or bookings.

<details>
<summary><strong>Sign-in screen</strong></summary>

![Shared sign-in page with an option to create an account](screenshots/sign-in.png)

</details>

### Operating a garage

A **lot** contains floors. Each **floor** starts with one premium zone. Add a **regular zone** to accept fixed-price bookings, then add individual **spaces** such as A01 and A02. A regular zone can charge by the hour or once per stay. Operators can disable a space or mark it for maintenance independently of whether a car is physically parked there.

![Inventory screen with floor and zone selectors, space occupancy, status controls and forms to create inventory](screenshots/inventory.png)

The gate accepts the ticket code from **Bookings**. The server checks the operator’s permissions, booking state and physical occupancy before changing the space.

![Gate screen after checking the example car into A01](screenshots/gate.png)

## How ParkBid prevents double booking

A stay from 10:00 to 11:30 uses three half-hour records starting at 10:00, 10:30 and 11:00. Another reservation can start at 11:30. Stays must begin in the future, use half-hour boundaries and last at most 24 hours.

- **Competing requests.** MongoDB enforces unique pairs of space and time, and car and time. Two requests for the same space cannot both commit. The conflicting request receives HTTP 409.
- **Expired holds.** Availability ignores expired records immediately. A new hold can reclaim them even before MongoDB’s background cleanup runs.
- **Payment retries.** The booking ID identifies the payment. Confirmation updates the allocation, wallet, ledger and ticket in one transaction. Repeating a successful confirmation returns the existing booking. Cancelling twice produces only one refund.
- **Pricing.** Amounts use integer paise. Hourly rates are prorated and rounded up to a paise. A flat rate applies once.

```mermaid
stateDiagram-v2
    [*] --> HELD : Reserve space
    HELD --> EXPIRED : Deadline passes
    HELD --> CANCELLED : Release hold
    HELD --> CONFIRMED : Pay from wallet
    CONFIRMED --> CANCELLED : Cancel before arrival and refund
    CONFIRMED --> INSIDE : Check in
    CONFIRMED --> ENDED : Missed stay
    INSIDE --> COMPLETED : Check out
```

The app derives expired holds and missed stays from timestamps. A car already inside can check out after the scheduled end.

## Architecture

| Layer | Implementation |
| --- | --- |
| [Web client](client/src) | React 19, Vite and Lucide icons. The browser calls the API through a [shared client](client/src/api/index.js). |
| [HTTP API](server/src/routes) | Node.js, Express 5, Zod validation, bcrypt password hashing and JWT authentication. |
| [Booking and wallet logic](server/src/services) | Holds, price calculations, ticket validation, wallet transfers and refunds. |
| [Persistent storage](server/src/models) | MongoDB with Mongoose, transactions and unique indexes. Use Atlas or a replica set. |
| [Optional cache](server/src/services/cache.js) | Redis stores the lot list for 30 seconds. A five-second lock coordinates cache fills. Lot changes invalidate the list. |

If Redis is unavailable, lot requests fall back to MongoDB. The `X-ParkBid-Cache` header reports `HIT`, `MISS` or `BYPASS`. Availability, authorization and payment decisions use MongoDB directly.

## Run locally

Use Node.js 22.24 or a compatible newer release, npm and a transaction-capable MongoDB deployment. A standalone MongoDB server cannot run the booking transactions. Redis is optional.

```sh
git clone https://github.com/najir83/ParkBid.git
cd ParkBid
npm --prefix server ci
npm --prefix client ci
cp server/.env.example server/.env
node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

Paste the generated value into `JWT_SECRET` in `server/.env`. Keep this file private. Use a development database for the walkthrough.

| Variable | Value |
| --- | --- |
| `MONGODB_URI` | Atlas or replica-set connection string. The app uses the `parkbid` database. Allow your development IP and grant the database user read/write access. |
| `JWT_SECRET` | Random signing secret of at least 32 characters. |
| `REDIS_URL` | Leave empty to disable caching. Prefer a TLS-enabled `rediss://` endpoint for hosted Redis. |
| `PORT` | Defaults to `4000`. The [Vite proxy](client/vite.config.js) targets this port. |
| `DEMO_CREDITS` | Defaults to `false`. Enable only for development wallet testing. |

### Run the client and API together

```sh
npm --prefix server run db:check
npm --prefix client run build
npm --prefix server start
```

Open [ParkBid](http://127.0.0.1:4000) or check [service health](http://127.0.0.1:4000/health). Express serves the built client. Rebuild after changing frontend code.

### Develop with live reload

Run `npm --prefix server run dev` in one terminal and `npm --prefix client run dev` in another. Open the URL printed by Vite, usually [localhost:5173](http://localhost:5173). Stop each process with Ctrl+C.

## Try a complete booking

A new database starts empty. These steps create the accounts, inventory and demo balance needed for a first reservation.

1. Register a driver, an owner and an admin through **Create account**. Use different emails. The following example assumes you registered the two addresses shown.
2. From the repository root, assign roles in the same database the API uses. Refresh the browser to see the new menus.

```sh
npm --prefix server run role -- owner@example.test OWNER
npm --prefix server run role -- admin@example.test ADMIN
```

Use `CUSTOMER` to restore a standard account. Anyone who can run this command with database access can change roles.

3. Sign in as the owner. Open **Inventory** and add a lot, floor 1, regular zone A at ₹50/hour, and space A01. Select the regular zone before adding the space.
4. Sign in as the driver and add a car in **Garage**. Fund the demo wallet using the instructions below.
5. Follow the [booking walkthrough](#a-90-minute-stay). Use a separate browser session for the operator. Check-in becomes available when the booked time starts.

<details>
<summary><strong>Credit ₹500 to the driver's demo wallet using Postman</strong></summary>

Set `DEMO_CREDITS=true` in `server/.env` and restart the server. The endpoint is disabled when `NODE_ENV=production`.

1. Send `POST /api/auth/login` with the driver’s email and password as JSON. Copy `data.user.id`.
2. Log in through the same endpoint with the admin credentials. Copy `data.token`.
3. Send `POST http://127.0.0.1:4000/api/wallet/credit` with the admin token as Bearer authentication. Replace the placeholder with the driver's ID.

```json
{
  "userId": "<driver-id>",
  "amountPaise": 50000
}
```

Each credit request adds funds again. The limit is ₹10,000 per request. Refresh the driver’s wallet, then reset `DEMO_CREDITS=false` and restart the server.

</details>

## API reference

Use JSON request bodies. Paths below are relative to `/api`. Except for registration and login, send `Authorization: Bearer <token>`. Login tokens expire after eight hours.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | Create an account or obtain a token |
| GET, PATCH | `/me` | Read or rename your profile |
| GET, POST | `/cars` | List or add personal cars |
| PUT, DELETE | `/cars/:id` | Edit or remove a car |
| GET, POST | `/lots`, `/lots/:id/floors` | Browse or create inventory |
| PUT, PATCH | `PUT /lots/:id`, `PATCH /floors/:id` | Edit a lot or renumber a floor |
| GET, POST | `/floors/:id/zones`, `/zones/:id/slots` | List or add zones and spaces |
| PUT, PATCH | `PUT /zones/:id/rates`, `PATCH /slots/:id` | Change rates or space status |
| GET | `/availability` | Quote a regular zone using `zoneId`, `start` and `end` |
| GET, POST | `/bookings` | List personal reservations or create a hold |
| POST | `/bookings/:id/confirm`, `/bookings/:id/cancel` | Pay, release or refund |
| GET | `/wallet`, `/wallet/transactions` | Read balances and ledger history |
| POST | `/wallet/credit` | Issue an admin-only development credit |
| POST | `/gate/entry`, `/gate/exit` | Validate a ticket and change occupancy |

To create a hold, send `slotId`, `carId`, `start`, `end` and the quoted `pricePaise`. Use ISO timestamps with a time-zone offset. A quote can go stale. On a conflict, refresh availability before retrying.

## Testing

Run the pricing and time-window tests with `node --test server/test/core.test.js`. The [booking lifecycle test](server/test/booking.test.js) starts a disposable local replica set. Install a local MongoDB server binary and point `MONGOD` to the executable.

```sh
MONGOD="$(command -v mongod)" npm --prefix server test
```

The suite exercises competing holds, payment retries, insufficient funds, refunds, expired holds, gate permissions and check-in and check-out. The lifecycle test simulates arrival by adjusting the test booking’s start time.

## Roadmap

- Premium-space auctions, live bids and settlement
- Background jobs with BullMQ
- Real payment processing and deployment
