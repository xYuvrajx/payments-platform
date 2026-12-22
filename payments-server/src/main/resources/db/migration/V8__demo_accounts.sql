ALTER TABLE users ADD COLUMN demo BOOLEAN NOT NULL DEFAULT false;

-- The people and shops every demo account deals with. 'no login' is not a bcrypt hash, so nobody can log in as them.
INSERT INTO users (email, password_hash, name, role, pin_hash, demo)
VALUES ('aman.verma@demo.invalid', 'no login', 'Aman Verma', 'CUSTOMER', 'no login', true),
       ('neha.kapoor@demo.invalid', 'no login', 'Neha Kapoor', 'CUSTOMER', 'no login', true),
       ('cornerbooks@demo.invalid', 'no login', 'Corner Books', 'MERCHANT', NULL, true),
       ('bluecup@demo.invalid', 'no login', 'Blue Cup Coffee', 'MERCHANT', NULL, true);

INSERT INTO merchants (owner_user_id, name, webhook_secret)
SELECT id, name, 'unused' FROM users WHERE demo AND role = 'MERCHANT';

INSERT INTO accounts (user_id, upi_id)
SELECT id, replace(email, '@demo.invalid', '@pay') FROM users WHERE demo AND role = 'CUSTOMER';

INSERT INTO accounts (merchant_id, upi_id)
SELECT m.id, replace(u.email, '@demo.invalid', '@pay') FROM merchants m JOIN users u ON u.id = m.owner_user_id WHERE u.demo;
