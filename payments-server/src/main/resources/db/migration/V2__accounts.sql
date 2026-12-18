CREATE TABLE accounts (
   id            BIGSERIAL   PRIMARY KEY,
   upi_id        VARCHAR(40) NOT NULL,
   user_id       BIGINT      REFERENCES users (id),
   merchant_id   BIGINT      REFERENCES merchants (id),
   system_type   VARCHAR(20) CHECK (system_type IN ('TOP_UP', 'PLATFORM_FEE')),
   balance_paise BIGINT      NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
   created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
   CONSTRAINT uq_accounts_upi_id UNIQUE (upi_id),
   CONSTRAINT uq_accounts_user_id UNIQUE (user_id),
   CONSTRAINT uq_accounts_merchant_id UNIQUE (merchant_id),
   CONSTRAINT uq_accounts_system_type UNIQUE (system_type),
   CHECK (num_nonnulls(user_id, merchant_id, system_type) = 1),
   CHECK (system_type IS NULL OR balance_paise = 0)
);

-- Only wallets update balance_paise. System balances come from ledger entries.
INSERT INTO accounts (system_type, upi_id)
VALUES ('TOP_UP', 'topup@pay'), ('PLATFORM_FEE', 'platform@pay');
