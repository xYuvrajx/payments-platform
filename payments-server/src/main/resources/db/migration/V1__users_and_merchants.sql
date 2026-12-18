CREATE TABLE users (
   id                  BIGSERIAL    PRIMARY KEY,
   email               VARCHAR(255) NOT NULL,
   password_hash       VARCHAR(255) NOT NULL,
   name                VARCHAR(100) NOT NULL,
   role                VARCHAR(10)  NOT NULL CHECK (role IN ('CUSTOMER', 'MERCHANT')),
   pin_hash            VARCHAR(255),
   failed_pin_attempts INT          NOT NULL DEFAULT 0 CHECK (failed_pin_attempts >= 0),
   pin_locked_until    TIMESTAMPTZ,
   created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
   CONSTRAINT uq_users_email UNIQUE (email),
   CHECK (role <> 'CUSTOMER' OR pin_hash IS NOT NULL)
);

CREATE TABLE merchants (
   id             BIGSERIAL     PRIMARY KEY,
   owner_user_id  BIGINT        NOT NULL REFERENCES users (id),
   name           VARCHAR(100)  NOT NULL,
   webhook_url    VARCHAR(2048),
   -- kept readable, not hashed: signing each webhook needs the secret itself
   webhook_secret VARCHAR(64)   NOT NULL,
   created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
   CONSTRAINT uq_merchants_owner_user_id UNIQUE (owner_user_id)
);

CREATE TABLE api_keys (
   id          BIGSERIAL    PRIMARY KEY,
   merchant_id BIGINT       NOT NULL REFERENCES merchants (id),
   name        VARCHAR(100) NOT NULL,
   key_hash    VARCHAR(64)  NOT NULL,
   revoked_at  TIMESTAMPTZ,
   created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
   CONSTRAINT uq_api_keys_key_hash UNIQUE (key_hash)
);
