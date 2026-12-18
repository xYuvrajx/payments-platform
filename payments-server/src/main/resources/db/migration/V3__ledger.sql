CREATE TABLE transactions (
   id         BIGSERIAL   PRIMARY KEY,
   type       VARCHAR(20) NOT NULL CHECK (type IN ('TOP_UP', 'TRANSFER', 'PAYMENT', 'REFUND')),
   created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ledger_entries (
   id             BIGSERIAL   PRIMARY KEY,
   transaction_id BIGINT      NOT NULL REFERENCES transactions (id),
   account_id     BIGINT      NOT NULL REFERENCES accounts (id),
   amount_paise   BIGINT      NOT NULL CHECK (amount_paise <> 0),
   -- null for system accounts, which keep no stored balance
   balance_after  BIGINT,
   created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE idempotency_keys (
   owner           VARCHAR(40)  NOT NULL,
   idempotency_key VARCHAR(100) NOT NULL,
   request_hash    VARCHAR(64)  NOT NULL,
   response_body   JSONB,
   created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
   PRIMARY KEY (owner, idempotency_key)
);
