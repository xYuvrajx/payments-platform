#!/usr/bin/env bash
# Demo data for the local dev database: customers you can send money to, shops,
# and about 50 pending payment requests for admin@local.com.
# Safe to run again: it only adds what's missing and never changes existing logins, balances or records.
set -eu
umask 077
container=payments-platform-dev-postgres
docker inspect "$container" >/dev/null
logins=$(mktemp /tmp/payments-demo.XXXXXXXX)
trap 'if [ ! -s "$logins" ]; then rm -f "$logins"; fi' EXIT

sql() {
    docker exec -i "$container" sh -c 'exec psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}

sql >"$logins" <<'SQL'
BEGIN;
DO $$
BEGIN
    IF current_database() <> 'payments_platform' OR to_regclass('public.payment_requests') IS NULL THEN
        RAISE EXCEPTION 'Expected the local payments_platform database with payment requests';
    END IF;
    IF NOT EXISTS (SELECT FROM flyway_schema_history WHERE version = '7' AND success) THEN
        RAISE EXCEPTION 'Run the payment link migration first';
    END IF;
END $$;

SELECT NOT EXISTS (SELECT FROM pg_extension WHERE extname = 'pgcrypto') AS need_crypto \gset
\if :need_crypto
CREATE EXTENSION pgcrypto;
\endif

-- Customers start with paise in their wallet; shops have a business name
CREATE TEMP TABLE demo_people (handle text, full_name text, business text, paise bigint);
INSERT INTO demo_people VALUES
    ('demo.aman',        'Aman Shah',      NULL,                   250000),
    ('demo.riya',        'Riya Kumar',     NULL,                   500000),
    ('demo.priya',       'Priya Nair',     NULL,                   320000),
    ('demo.arjun',       'Arjun Mehta',    NULL,                   185000),
    ('demo.sana',        'Sana Qureshi',   NULL,                   410000),
    ('demo.vikram',      'Vikram Singh',   NULL,                    95000),
    ('demo.meera',       'Meera Iyer',     NULL,                   640000),
    ('demo.rohan',       'Rohan Bose',     NULL,                   275000),
    ('demo.cafe',        'Neha Rao',       'Banyan Cafe',          NULL),
    ('demo.books',       'Kabir Das',      'Corner Books',         NULL),
    ('demo.grocer',      'Farhan Ali',     'Green Basket Grocers', NULL),
    ('demo.pharmacy',    'Kavita Menon',   'Lifeline Pharmacy',    NULL),
    ('demo.kitchen',     'Harpreet Gill',  'Saffron Bowl Kitchen', NULL),
    ('demo.salon',       'Ananya Ghosh',   'Blue Lotus Salon',     NULL),
    ('demo.gym',         'Deepak Yadav',   'Ironside Fitness',     NULL),
    ('demo.tuition',     'Sunita Joshi',   'Bright Minds Tuition', NULL),
    ('demo.cabs',        'Imran Sheikh',   'Northstar Cabs',       NULL),
    ('demo.laundry',     'Lakshmi Pillai', 'Fresh Fold Laundry',   NULL),
    ('demo.electronics', 'Nikhil Bansal',  'Volt Electronics',     NULL),
    ('demo.bakery',      'Tara D''Souza',  'Sunrise Bakery',       NULL);

-- Requests to admin@local.com unless to_admin is false (an open payment link).
-- asked is how long ago the shop sent it, lasts is how long it stays open from now:
-- longer than the app's 24-hour limit, so there's time to try them all
CREATE TEMP TABLE demo_requests (shop text, order_ref text, paise bigint, to_admin boolean, asked interval, lasts interval);
INSERT INTO demo_requests VALUES
    ('demo.cafe',        'demo.cafe-001',  18000,   true,  '0',                  '24 hours'),
    ('demo.books',       'demo.books-001', 49900,   false, '0',                  '24 hours'),
    ('demo.cafe',        'BC-20412',       24500,   true,  '35 minutes',         '7 hours'),
    ('demo.cafe',        'BC-20398',       12000,   true,  '3 hours',            '5 days'),
    ('demo.cafe',        'BC-20377',       38900,   true,  '9 hours',            '6 days'),
    ('demo.cafe',        'BC-20351',       8900,    true,  '1 day',              '4 days'),
    ('demo.cafe',        'BC-20333',       51200,   true,  '2 days 3 hours',     '6 days'),
    ('demo.books',       'CB-7731',        49900,   true,  '2 hours',            '6 days'),
    ('demo.books',       'CB-7724',        125000,  true,  '6 hours',            '7 days'),
    ('demo.books',       'CB-7702',        34950,   true,  '1 day 3 hours',      '3 days'),
    ('demo.books',       'CB-7689',        79900,   true,  '2 days 7 hours',     '5 days'),
    ('demo.grocer',      'GB-58210',       184275,  true,  '20 minutes',         '5 days'),
    ('demo.grocer',      'GB-58176',       65400,   true,  '4 hours',            '7 days'),
    ('demo.grocer',      'GB-58133',       231040,  true,  '11 hours',           '6 days'),
    ('demo.grocer',      'GB-58091',       43220,   true,  '1 day 2 hours',      '4 days'),
    ('demo.grocer',      'GB-58047',       12900,   true,  '2 days',             '3 days'),
    ('demo.grocer',      'GB-57998',       97860,   true,  '2 days 8 hours',     '6 days'),
    ('demo.pharmacy',    'RX-30418',       28640,   true,  '1 hour',             '2 days'),
    ('demo.pharmacy',    'RX-30397',       112000,  true,  '5 hours',            '6 days'),
    ('demo.pharmacy',    'RX-30355',       7450,    true,  '14 hours',           '5 days'),
    ('demo.pharmacy',    'RX-30329',       54000,   true,  '1 day 6 hours',      '7 days'),
    ('demo.pharmacy',    'RX-30301',       189500,  true,  '2 days 1 hour',      '7 days'),
    ('demo.kitchen',     'SBK-1189',       68000,   true,  '15 minutes',         '4 hours'),
    ('demo.kitchen',     'SBK-1176',       145000,  true,  '2 hours 30 minutes', '6 days'),
    ('demo.kitchen',     'SBK-1152',       39500,   true,  '8 hours',            '5 days'),
    ('demo.kitchen',     'SBK-1131',       21200,   true,  '1 day 1 hour',       '7 days'),
    ('demo.kitchen',     'SBK-1104',       94500,   true,  '2 days 4 hours',     '3 days'),
    ('demo.salon',       'BLS-APPT-224',   75000,   true,  '3 hours',            '6 days'),
    ('demo.salon',       'BLS-APPT-219',   240000,  true,  '12 hours',           '7 days'),
    ('demo.salon',       'BLS-APPT-211',   45000,   true,  '1 day 8 hours',      '4 days'),
    ('demo.gym',         'IRF-JAN-2027',   299900,  true,  '6 hours',            '7 days'),
    ('demo.gym',         'IRF-PT-0412',    850000,  true,  '1 day',              '6 days'),
    ('demo.gym',         'IRF-LOCKER-88',  120000,  true,  '2 days 2 hours',     '5 days'),
    ('demo.tuition',     'FEE-DEC-2026',   450000,  true,  '4 hours',            '7 days'),
    ('demo.tuition',     'BOOKS-GR10',     150000,  true,  '1 day 5 hours',      '6 days'),
    ('demo.tuition',     'TESTS-JAN-2027', 300000,  true,  '2 days 6 hours',     '5 days'),
    ('demo.cabs',        'RIDE-8F3K2',     18600,   true,  '10 minutes',         '3 hours'),
    ('demo.cabs',        'RIDE-8E9Q7',     34200,   true,  '1 hour 20 minutes',  '5 days'),
    ('demo.cabs',        'RIDE-8E1M4',     9760,    true,  '7 hours',            '6 days'),
    ('demo.cabs',        'RIDE-8D6T9',     52800,   true,  '18 hours',           '4 days'),
    ('demo.cabs',        'RIDE-8C2W5',     124000,  true,  '1 day 9 hours',      '7 days'),
    ('demo.laundry',     'FFL-4471',       24000,   true,  '2 hours 15 minutes', '6 days'),
    ('demo.laundry',     'FFL-4458',       41500,   true,  '10 hours',           '5 days'),
    ('demo.laundry',     'FFL-4436',       18000,   true,  '1 day 7 hours',      '7 days'),
    ('demo.electronics', 'VE-90127',       1499900, true,  '45 minutes',         '7 days'),
    ('demo.electronics', 'VE-90108',       129900,  true,  '5 hours 30 minutes', '6 days'),
    ('demo.electronics', 'VE-90086',       64900,   true,  '13 hours',           '5 days'),
    ('demo.electronics', 'VE-90051',       2499000, true,  '1 day 4 hours',      '4 days'),
    ('demo.bakery',      'SB-0619',        8500,    true,  '25 minutes',         '9 hours'),
    ('demo.bakery',      'SB-0611',        42000,   true,  '3 hours 40 minutes', '6 days'),
    ('demo.bakery',      'SB-0598',        115000,  true,  '9 hours 30 minutes', '7 days'),
    ('demo.bakery',      'SB-0587',        6000,    true,  '1 day 10 hours',     '5 days');

CREATE TEMP TABLE demo_logins (email text, password text, pin text, upi text);
DO $$
DECLARE
    person record;
    owner_id bigint;
    shop_id bigint;
    wallet_id bigint;
    tx_id bigint;
    topup_id bigint;
    pwd text;
    new_pin text;
BEGIN
    SELECT id INTO STRICT topup_id FROM accounts WHERE system_type = 'TOP_UP';

    FOR person IN SELECT * FROM demo_people LOOP
        CONTINUE WHEN EXISTS (SELECT FROM users WHERE email = person.handle || '@local.com');
        pwd := encode(gen_random_bytes(12), 'hex');
        new_pin := CASE WHEN person.business IS NULL THEN lpad(random(0, 9999)::text, 4, '0') END;
        INSERT INTO users (email, password_hash, name, role, pin_hash)
        VALUES (person.handle || '@local.com', crypt(pwd, gen_salt('bf', 10)), person.full_name,
                CASE WHEN person.business IS NULL THEN 'CUSTOMER' ELSE 'MERCHANT' END,
                crypt(new_pin, gen_salt('bf', 10)))
        RETURNING id INTO owner_id;

        IF person.business IS NULL THEN
            INSERT INTO accounts (user_id, upi_id, balance_paise)
            VALUES (owner_id, person.handle || '@pay', person.paise) RETURNING id INTO wallet_id;
            INSERT INTO transactions (type) VALUES ('TOP_UP') RETURNING id INTO tx_id;
            INSERT INTO ledger_entries (transaction_id, account_id, amount_paise, balance_after)
            VALUES (tx_id, topup_id, -person.paise, NULL), (tx_id, wallet_id, person.paise, person.paise);
        ELSE
            INSERT INTO merchants (owner_user_id, name, webhook_secret)
            VALUES (owner_id, person.business, 'whsec_' || translate(encode(gen_random_bytes(32), 'base64'), '+/=', '-_'))
            RETURNING id INTO shop_id;
            INSERT INTO accounts (merchant_id, upi_id) VALUES (shop_id, person.handle || '@pay');
        END IF;
        INSERT INTO demo_logins VALUES (person.handle || '@local.com', pwd, new_pin, person.handle || '@pay');
    END LOOP;

    IF NOT EXISTS (SELECT FROM users WHERE email = 'admin@local.com' AND role = 'CUSTOMER') THEN
        RAISE NOTICE 'No customer wallet for admin@local.com, so only payment links are added';
    END IF;

    IF EXISTS (
        SELECT FROM demo_logins d
          JOIN accounts a ON a.upi_id = d.upi
         WHERE d.pin IS NOT NULL
           AND (a.balance_paise <> (SELECT sum(amount_paise) FROM ledger_entries WHERE account_id = a.id)
                OR NOT EXISTS (
                    SELECT FROM ledger_entries e JOIN ledger_entries funding USING (transaction_id)
                     WHERE e.account_id = a.id AND funding.account_id = topup_id
                       AND funding.amount_paise = -e.amount_paise AND e.balance_after = a.balance_paise
                ))
    ) OR (SELECT count(*) FROM demo_logins d LEFT JOIN accounts a ON a.upi_id = d.upi WHERE a.id IS NULL) > 0 THEN
        RAISE EXCEPTION 'Demo wallet or ledger check failed';
    END IF;
END $$;

-- Oldest first, so ids follow the order the shops asked in, like real requests.
-- A shop's order reference is only used once, which is what keeps a rerun from adding copies
INSERT INTO payment_requests (merchant_id, customer_account_id, order_ref, amount_paise, created_at, expires_at)
SELECT m.id, admin.id, r.order_ref, r.paise, now() - r.asked, now() + r.lasts
  FROM demo_requests r
  JOIN users owner ON owner.email = r.shop || '@local.com'
  JOIN merchants m ON m.owner_user_id = owner.id
  LEFT JOIN accounts admin ON r.to_admin AND admin.user_id = (SELECT id FROM users WHERE email = 'admin@local.com' AND role = 'CUSTOMER')
 WHERE (admin.id IS NOT NULL OR NOT r.to_admin)
   AND NOT EXISTS (SELECT FROM payment_requests p WHERE p.merchant_id = m.id AND p.order_ref = r.order_ref)
 ORDER BY r.asked DESC;

\if :need_crypto
DROP EXTENSION pgcrypto;
\endif
COMMIT;
SELECT email, password, pin, upi FROM demo_logins ORDER BY email;
SQL

if [ -s "$logins" ]; then
    echo "Created $(wc -l < "$logins" | tr -d ' ') demo logins. Private login file (email|password|PIN|UPI): $logins"
else
    echo "Demo logins already exist. None added."
fi

sql <<'SQL'
SELECT format('admin@local.com has %s pending requests from %s shops', count(*), count(DISTINCT p.merchant_id))
  FROM payment_requests p
  JOIN accounts a ON a.id = p.customer_account_id
  JOIN users u ON u.id = a.user_id
 WHERE u.email = 'admin@local.com' AND p.status = 'PENDING' AND p.expires_at > now();
SELECT 'Customers to send money to: ' || string_agg(a.upi_id, ', ' ORDER BY a.upi_id)
  FROM accounts a JOIN users u ON u.id = a.user_id
 WHERE u.email LIKE 'demo.%@local.com' AND u.role = 'CUSTOMER';
SQL
