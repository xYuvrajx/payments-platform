ALTER TABLE transactions ADD COLUMN original_transaction_id BIGINT REFERENCES transactions (id);
ALTER TABLE transactions ADD CHECK ((type = 'REFUND') = (original_transaction_id IS NOT NULL));

CREATE TABLE payment_requests (
   id                  BIGSERIAL    PRIMARY KEY,
   merchant_id         BIGINT       NOT NULL REFERENCES merchants (id),
   customer_account_id BIGINT       NOT NULL REFERENCES accounts (id),
   order_ref           VARCHAR(100) NOT NULL,
   amount_paise        BIGINT       NOT NULL CHECK (amount_paise >= 100),
   status              VARCHAR(20)  NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED', 'EXPIRED', 'REFUNDED')),
   expires_at          TIMESTAMPTZ  NOT NULL,
   refunded_paise      BIGINT       NOT NULL DEFAULT 0 CHECK (refunded_paise BETWEEN 0 AND amount_paise),
   transaction_id      BIGINT       REFERENCES transactions (id),
   created_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);
