# payments-platform

A UPI-style wallet and payments platform. Customers pay each other and merchants, merchants refund and get signed webhooks, and every movement of money goes through a double-entry ledger.

Try it on the [live site](https://payments-by-yuvraj.vercel.app): **Try the demo** opens a ready-made account without signing up, or sign up as a customer or a merchant.

<p>
  <img src="docs/demo-desktop.gif" width="75.26%" alt="On the live site in a desktop browser, Yuvraj Chaudhari logs in, sends ₹250 to a UPI ID, approves a ₹180 shop request with a PIN and opens the passbook. The shop then logs in and refunds ₹50 of that order."><img src="docs/demo-mobile.gif" width="23.64%" alt="The same steps on the live site in a phone browser, in step with the desktop recording.">
</p>

## What it does

- Customers sign up with a UPI-style ID such as `riya@pay` and a 4-digit PIN. They add demo money to their wallet (no bank account is charged) and send money to other customers. Before a transfer, the app shows the recipient's name and asks for the PIN.
- Merchants request a payment from a customer, such as ₹499 for order #1042, or create a single-use payment link that any customer can pay. The customer approves with their PIN, or declines a request sent to them. Unpaid requests expire after a time the merchant sets, from 1 minute to 24 hours.
- Merchants refund all or part of a payment, in one go or several. The platform keeps its 2% fee on each payment, including refunded ones.
- Merchants get a signed webhook when a payment is approved, declined, expired or refunded. They can see every delivery and replay failed ones.
- Merchant servers create, read and refund payment requests through `/v1/payment-requests` with an API key. A key is shown once and can be revoked.
- Customers have a passbook of their latest transactions, showing the other party, the order reference and the balance after each one.
- Visitors can try a demo. Each one gets a new customer account with a balance, a week of history and two shops waiting to be paid. It can be used until its login ends, an hour later.
- The dashboard is one web app with a customer side and a merchant side, built for phones, tablets and laptops.

## How it works

- **Double-entry ledger.** Each money movement is a transaction whose `ledger_entries` rows sum to zero: two rows for a top-up, transfer or refund, and three for a payment (customer, merchant and platform fee). The passbook reads these rows directly.
- **Whole paise.** Amounts are paise in a `long`, never a floating-point number, and a JSON amount with a fraction is rejected. Balances can't go below zero: the code checks first, and a database constraint backs it up.
- **Ordered row locks.** Posting a transaction locks the wallets involved with `SELECT … FOR UPDATE`, always in account ID order, so parallel transfers can't overdraw a wallet or deadlock. The top-up and fee accounts are never locked; their balances come from the ledger.
- **Idempotency keys.** Every request that moves money or creates a payment request needs an `Idempotency-Key` header. A retry with the same key gets the first response back, and the same key on a different request gets a 422. The key is claimed in the same database transaction, so parallel copies move money once.
- **Payment requests and refunds.** Approve, decline and expire are each one conditional `UPDATE` on a pending request, so only one can win. Approval posts a `PAYMENT` transaction. Each refund posts a `REFUND` transaction linked to the original payment; there is no refunds table. A conditional update keeps the refunded total within the amount paid.
- **Outbox to Kafka to webhooks.** An event is saved to `outbox_events` in the same transaction as the change it describes. A relay publishes it to Kafka, keyed by merchant, and marks it sent once Kafka acknowledges it. If the merchant has set a webhook URL, a Kafka consumer records a delivery and a sender posts it, signed with HMAC-SHA256 in an `X-Pay-Signature: t=…,v1=…` header. A failed delivery is retried after 1, 5 and 30 minutes, then 2, 6, 12 and 24 hours. After that it is marked failed until the merchant replays it. A webhook URL must point at a public address, so a webhook can't reach the server itself or its private network.
- **Rate limits.** Redis token buckets, each updated atomically by a Lua script. Every request to `/api` and `/v1` is checked before authentication: 30 a second per client IP and 200 a second in total. API keys also get 10 a second with bursts of 20, login attempts 5 a minute per email, recipient lookups 30 a minute per customer, and new demo accounts 6 a minute in total, with bursts of 30. Over the limit, the server returns 429 with `Retry-After`. If Redis is down, requests go through.
- **Authentication.** Two Spring Security filter chains. People log in for a JWT that lasts an hour and use it on `/api`; merchant servers send an API key to `/v1`. API keys are stored as SHA-256 hashes, and passwords and PINs as bcrypt hashes. Five wrong PINs lock the PIN for 15 minutes.
- **Plain SQL.** Repositories use `JdbcClient` instead of JPA, so every lock and conditional update is visible in the code. Flyway migrations own the schema. Errors come back as `ProblemDetail` JSON, with a message for each invalid field.

For the architecture, database, API, main flows, money rules and design decisions, open [docs/platform.html](docs/platform.html) in a browser.

## Stack

- **payments-server**: Java 25, Spring Boot 4.2 (Web MVC, Security, JDBC, Kafka, Data Redis), PostgreSQL with Flyway, Kafka and Redis. Production runs it as a GraalVM native image.
- **dashboard**: Next.js 16, React 19, TypeScript and CSS modules.

## Run locally

You'll need Java 25, Node.js 24 with npm, and Docker Compose. Run these commands from the repository root.

1. Copy `payments-server/.env.example` to `payments-server/.env.local` and set `JWT_SECRET` to a random string of at least 32 bytes, for example from `openssl rand -base64 48`. Docker Compose and the server both read this file.
2. Start PostgreSQL, Kafka and Redis, then the server.

   ```sh
   docker compose --env-file payments-server/.env.local up -d
   ./mvnw -pl payments-server spring-boot:run
   ```

3. In another terminal, start the [local dashboard](http://localhost:3000).

   ```sh
   npm --prefix dashboard ci
   npm --prefix dashboard run dev
   ```

The server runs on port 8092, and Flyway creates the tables on first start. The dashboard forwards `/api` and `/v1` to `PAYMENTS_SERVER_URL`, which defaults to `http://localhost:8092`. The ports for PostgreSQL (5432), Kafka (9092), Redis (6379) and the server come from `payments-server/.env.local`. Compose names its containers `payments-platform-dev-postgres`, `-kafka` and `-redis`. PostgreSQL and Kafka keep their data in named volumes; Redis keeps nothing on disk.

The "Ask about this project" button is optional, and hidden until you set it up. It needs [docs-assistant](https://github.com/xYuvrajx/docs-assistant) running: copy `dashboard/.env.example` to `dashboard/.env.local`, and fill in its address and API key.

To try a payment, sign up a customer and a merchant in the dashboard, and add money as the customer. The dashboard keeps one login per browser, so use a private window for the second account, or log out and back in. As the merchant, request a payment from the customer's UPI ID. It shows up on the customer's home screen. Open it there and approve it with the customer's PIN.

## Tests

```sh
./mvnw test
```

The tests start their own PostgreSQL, Kafka and Redis with Testcontainers, so Docker must be running. Like the server, they read `payments-server/.env.local`, so create it first (step 1 of Run locally). They focus on the ways money could go wrong: parallel transfers keep every wallet balanced, a retried request moves money once, an approval racing an expiry or another approval has one winner, and parallel refunds never exceed the payment. Others cover the rate limits, the outbox relay and webhook deliveries. The test containers are named `payments-platform-test-*` and keep their data in memory.

`node --test dashboard/tests/money.test.mjs` checks the dashboard's time formatting, rupee parsing and fee rounding.

## Performance

Measured on 20 December 2026 with the server on the JVM (Java 25, default settings) on an Apple M5 Mac with 10 cores and 16 GB. PostgreSQL, Kafka and Redis ran in Docker on the same machine, and so did the load generator: a small script, not kept in the repo, that sends `POST /api/transfers` at a fixed rate, ₹1 each, between random pairs of 200 funded customers. Each customer came from its own IP address through `X-Forwarded-For`, the way Caddy forwards real clients.

| Offered | Completed | p50 | p95 | p99 |
|---|---|---|---|---|
| 100 a second for 60 s | 6,000 of 6,000, 99 a second | 73 ms | 186 ms | 1.2 s |
| 190 a second for 60 s | 11,400 of 11,400, 117 a second | 18.6 s | 35.8 s | 37.6 s |
| 400 a second for 20 s | 8,000 of 8,000, 106 a second | 29.3 s | 53.7 s | 55.4 s |

- The server tops out at about 120 transfers a second, and the limit is CPU: each transfer checks the PIN with bcrypt (cost 10). With 30 database connections instead of the default 10, it still managed 119 a second, with every core busy.
- Beyond that, requests wait instead of failing. The rate limits are higher than this machine can serve, and the limiter only sees requests as fast as the server takes them, so even at 400 a second no request got a 429.
- After 37,150 transfers in all (the three runs above, two warm-ups and the 30-connection run), the ledger still summed to zero, every transaction balanced and no balance was negative.
- `TransferServiceTests` checks something else: it starts 1,000 transfers at once against the service and PostgreSQL and checks that every wallet stays balanced. The test takes about 1.4 s. It measures correctness under contention, not HTTP speed.
- The live server runs on a 1 GB VM with a small share of one CPU, so its limit is far lower than these numbers.

## Deployment

On every push to `main` that changes the server, GitHub Actions ([payments-server-native.yml](.github/workflows/payments-server-native.yml)) compiles payments-server to a GraalVM native image and copies it to an Oracle Cloud Always Free VM with 1 GB of RAM. An install script swaps in the new binary and rolls back if the health check fails. The server runs as a systemd service with a 128 MB heap, listening only on localhost port 8092. Caddy serves it over HTTPS on port 8082 with a Let's Encrypt certificate for the VM's IP address.

The same VM and Caddy also serve the feature-flags project. PostgreSQL and Redis run there too: one PostgreSQL server with a separate database for each project, and Redis with no persistence, since it holds only rate-limit counters. Kafka is a managed free-tier cluster, and the dashboard is on Vercel.
