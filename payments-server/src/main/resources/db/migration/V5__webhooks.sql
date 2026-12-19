CREATE TABLE outbox_events (
   id           BIGSERIAL   PRIMARY KEY,
   merchant_id  BIGINT      NOT NULL REFERENCES merchants (id),
   type         VARCHAR(40) NOT NULL,
   payload      JSONB       NOT NULL,
   created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
   published_at TIMESTAMPTZ
);

-- The relay polls for unpublished rows every second; this index holds only those
CREATE INDEX idx_outbox_events_unpublished ON outbox_events (id) WHERE published_at IS NULL;

CREATE TABLE webhook_deliveries (
   id              BIGSERIAL    PRIMARY KEY,
   event_id        BIGINT       NOT NULL REFERENCES outbox_events (id),
   merchant_id     BIGINT       NOT NULL REFERENCES merchants (id),
   status          VARCHAR(20)  NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DELIVERED', 'DEAD')),
   attempts        INT          NOT NULL DEFAULT 0,
   next_attempt_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
   last_error      VARCHAR(500),
   delivered_at    TIMESTAMPTZ,
   created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
   CONSTRAINT uq_webhook_deliveries_event_id UNIQUE (event_id)
);
