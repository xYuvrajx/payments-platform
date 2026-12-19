# Plan: Payments Platform (Spring Boot), 2 days

## Goal
- One new resume project next to feature-flags, aimed at Java backend roles in general, not only fintech.
- It should show concurrency, idempotency, event-driven design and safe money handling, all things you can explain in an interview.

## What it does
- Customers sign up, get a UPI-style ID (e.g. `yuvraj@pay`), add money to their wallet, and pay each other.
- Merchants create payment requests ("pay ₹499 for order #123"); the customer approves with a PIN, declines, or lets it expire.
- Merchants can refund in full or in part, and get webhooks for every event.
- Show each account’s balance and transaction history. Read history directly from `ledger_entries` joined to `transactions`. No separate passbook table is needed.

## How it works
- Double-entry ledger: every money movement is a debit row plus a credit row that add up to zero, so money is never created or lost.
- Money is stored as whole paise (`long`), never `double`.
- Row locks (`SELECT … FOR UPDATE`), always taken in account-ID order, so two transfers never overdraw an account or block each other forever.
- Idempotency keys, so a retried request never charges twice.
- A payment request records the merchant, customer wallet, order reference, amount, expiry and status. It starts pending and can be approved, declined or expired. Only approval creates a PAYMENT and sets payment_requests.transaction_id.
- Each full or partial refund creates a REFUND transaction with its own ledger entries. Only refunds set transactions.original_transaction_id, a foreign key to the original PAYMENT. Multiple refunds can reference the same payment. No separate refunds table.
- In the same database transaction, conditionally increase payment_requests.refunded_paise without exceeding the paid amount. Mark the request refunded when the full amount has been returned.
- Outbox table → Kafka → webhook sender, with HMAC signatures, retries with backoff, a dead-letter state and replay.
- Redis rate limiting per API key; JWT login for customers, API keys for merchants (as in feature-flags).
- Plain SQL with JdbcClient (no JPA), so every lock and update is visible in the code.

## Day 1
- Setup: Postgres, Kafka and Redis in Docker; Flyway schema; login and API keys.
- Ledger, add money, transfers, idempotency, payment requests, refunds, outbox.
- Test files for the core: parallel transfers keep the total unchanged, a duplicate request doesn't double-charge, approve-vs-expire race.

## Day 2
- Kafka relay and webhook delivery with retries; Redis rate limiting.
- Demo script (1,000 parallel transfers) and load-test numbers for the resume.
- README, DECISIONS.md, demo GIF, deploy; walk through the core code until you can explain it.

## For you to decide
- Project name and UPI ID ending (`payments-platform`, `@pay`)?
- Which dashboard flows should the demo GIF show?
- Deploy it (free tiers make Kafka hard), or run it locally with Docker for the demo?
- Anything to add or drop?

## Notes from the planning session (2026-12-18)
- Why this project: the job search is for Java backend roles (junior–mid), not only fintech. Ahmedabad, Gandhinagar and GIFT City come first, then other Indian metros. Payments was picked over flash-sale booking, a job scheduler and a Spring AI app, because it shows the backend skills interviewers ask about everywhere.
- It's the only new project. The resume will have feature-flags and this one. stock-exchange-sim stays off.
- Deadline: 2 days, without cutting complexity. Write test files for the core only (ledger, transfers, idempotency, payment-request flow); skip the rest.
- **Nothing gets built until the user says "start".** The user is still planning; adding a requirement is not a go-ahead.
- Copy conventions from `~/Projects/Personal/feature-flags`:
  - Spring Boot 4.2.0 and Java 25.
  - One git-ignored `.env`, read by both Docker Compose and Spring.
  - Flyway migrations with `ddl-auto: validate`.
  - Errors as ProblemDetail through a `GlobalExceptionHandler`.
  - Two Spring Security filter chains: JWT for people, SHA-256-hashed API keys for apps.
  - DECISIONS.md written in the same style.
- Docker, per the global CLAUDE.md:
  - Name every container and volume: `payments-platform-dev-<service>`, `payments-platform-test-<service>`.
  - Dev volumes get the label `keep=true`.
  - Testcontainers containers are named, labelled `temp=true`, and keep their data on tmpfs (see `stock-exchange-sim/exchange-server/src/test/.../TestcontainersConfig.java`).
  - Every volume an image declares needs a named mount: postgres:18 declares `/var/lib/postgresql`, redis declares `/data`. Check apache/kafka's with `docker image inspect` before writing compose.yaml.
- Ports already used by other projects: feature-flags 5432 / 8080 / 8090, stock-exchange-sim 5434 / 8100 / 3002. Pick free ones (check with `lsof`).
- Docker Desktop must be running: `open -a Docker`.
