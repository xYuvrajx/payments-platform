-- Each request gets an unguessable token for its /pay/{token} page
ALTER TABLE payment_requests ADD COLUMN token VARCHAR(32) NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '');
ALTER TABLE payment_requests ADD CONSTRAINT uq_payment_requests_token UNIQUE (token);

-- A payment link has no customer until someone pays it; paid, declined and refunded requests always have one
ALTER TABLE payment_requests ALTER COLUMN customer_account_id DROP NOT NULL;
ALTER TABLE payment_requests ADD CHECK (customer_account_id IS NOT NULL OR status IN ('PENDING', 'EXPIRED'));
