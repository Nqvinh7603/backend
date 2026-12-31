-- Seed data for schema.sql. Deterministic (no random()): every run, and the precomputed expected results, see the same rows.
-- Traps on purpose: NULL country / category / coupon / referrer, emails that differ only in case, double-posted
-- transactions, deleted order ids (gaps), orders sharing a timestamp, wallets whose stored balance drifted,
-- a category with no products, users with no wallet and no order.

INSERT INTO categories (id, name, parent_id) VALUES
  (1, 'Electronics', NULL),
  (2, 'Phones', 1),
  (3, 'Laptops', 1),
  (4, 'Accessories', 1),
  (5, 'Home', NULL),
  (6, 'Kitchen', 5),
  (7, 'Books', NULL),
  (8, 'Toys', NULL);

INSERT INTO products (id, category_id, name, price, active) VALUES
  (1, 2, 'Pixel 9', 799.00, true),
  (2, 2, 'Galaxy S25', 899.00, true),
  (3, 2, 'iPhone 16', 899.00, true),
  (4, 2, 'Nokia 3310', 59.00, false),
  (5, 3, 'ThinkPad X1', 1499.00, true),
  (6, 3, 'MacBook Air', 1199.00, true),
  (7, 3, 'Chromebook', 329.00, false),
  (8, 4, 'USB-C cable', 9.90, true),
  (9, 4, 'Charger 65W', 39.00, true),
  (10, 4, 'Phone case', 15.00, true),
  (11, 4, 'Screen protector', 12.50, true),
  (12, 4, 'Power bank', 39.00, true),
  (13, 6, 'Rice cooker', 89.00, true),
  (14, 6, 'Kettle', 29.00, true),
  (15, 6, 'Chef knife', 59.00, false),
  (16, 6, 'Coffee grinder', 49.00, true),
  (17, 5, 'Desk lamp', 25.00, true),
  (18, 5, 'Office chair', 199.00, true),
  (19, 7, 'Designing Data-Intensive Applications', 45.00, true),
  (20, 7, 'Effective Java', 42.00, true),
  (21, 7, 'SQL Antipatterns', 35.00, true),
  (22, NULL, 'Mystery box', 19.00, true),
  (23, NULL, 'Gift card 50', 50.00, true),
  (24, 1, 'Smart watch', 249.00, true),
  (25, 1, 'Earbuds', 129.00, false);

INSERT INTO users (id, email, full_name, country, referred_by, created_at) VALUES
  (1, 'an.nguyen@example.com', 'Nguyen Van An', 'VN', NULL, '2026-01-03 09:00+00'),
  (2, 'binh.pham@example.com', 'Pham Thi Binh', 'VN', 1, '2026-01-10 10:30+00'),
  (3, 'chi.vo@example.com', 'Vo Minh Chi', 'VN', 1, '2026-01-15 08:15+00'),
  (4, 'dung.hoang@example.com', 'Hoang Dung', 'SG', NULL, '2026-02-01 12:00+00'),
  (5, 'em.do@example.com', 'Do Thi Em', 'VN', 2, '2026-02-03 14:20+00'),
  (6, 'giang.bui@example.com', 'Bui Giang', NULL, NULL, '2026-02-11 07:45+00'),
  (7, 'binh.tran@example.com', 'Tran Binh', 'VN', 3, '2026-02-20 19:00+00'),
  (8, 'hai.ly@example.com', 'Ly Hai', 'TH', 4, '2026-03-02 11:11+00'),
  (9, 'khoa.dang@example.com', 'Dang Khoa', 'VN', NULL, '2026-03-05 09:30+00'),
  (10, 'lan.mai@example.com', 'Mai Lan', 'US', 4, '2026-03-09 16:00+00'),
  (11, 'minh.ha@example.com', 'Ha Minh', 'VN', 9, '2026-03-18 13:40+00'),
  (12, 'hoa.le@example.com', 'Le Hoa', 'VN', NULL, '2026-03-22 08:00+00'),
  (13, 'nam.trinh@example.com', 'Trinh Nam', NULL, 9, '2026-04-01 10:10+00'),
  (14, 'oanh.phan@example.com', 'Phan Oanh', 'SG', 4, '2026-04-07 15:25+00'),
  (15, 'phuc.vu@example.com', 'Vu Phuc', 'VN', 11, '2026-04-12 09:05+00'),
  (16, 'quang.ngo@example.com', 'Ngo Quang', 'VN', NULL, '2026-04-19 17:50+00'),
  (17, 'son.duong@example.com', 'Duong Son', 'TH', 8, '2026-05-02 06:30+00'),
  (18, 'thao.lam@example.com', 'Lam Thao', NULL, NULL, '2026-05-06 12:12+00'),
  (19, 'uyen.cao@example.com', 'Cao Uyen', 'VN', 1, '2026-05-14 20:00+00'),
  (20, 'viet.dinh@example.com', 'Dinh Viet', 'US', 10, '2026-05-21 09:45+00'),
  (21, 'xuan.ta@example.com', 'Ta Xuan', 'VN', NULL, '2026-06-01 08:20+00'),
  (22, 'yen.luu@example.com', 'Luu Yen', 'SG', 14, '2026-06-04 10:00+00'),
  (23, 'bao.kieu@example.com', 'Kieu Bao', 'VN', 11, '2026-06-10 14:35+00'),
  (24, 'cuong.mac@example.com', 'Mac Cuong', NULL, NULL, '2026-06-18 11:00+00'),
  (25, 'duc.thai@example.com', 'Thai Duc', 'VN', 2, '2026-06-25 16:40+00'),
  (26, 'ha.quach@example.com', 'Quach Ha', 'TH', 17, '2026-07-02 09:00+00'),
  (27, 'kim.lo@example.com', 'Lo Kim', 'VN', NULL, '2026-07-08 13:15+00'),
  (28, 'long.ung@example.com', 'Ung Long', 'US', 20, '2026-07-15 07:00+00'),
  (29, 'my.chau@example.com', 'Chau My', 'VN', 9, '2026-07-22 18:30+00'),
  (30, 'ngoc.tang@example.com', 'Tang Ngoc', NULL, NULL, '2026-08-01 10:50+00'),
  (31, 'Binh.Tran@example.com', 'Tran Binh', 'VN', NULL, '2026-08-05 09:00+00'),
  (32, 'phong.lai@example.com', 'Lai Phong', 'VN', 15, '2026-08-12 12:25+00'),
  (33, 'quyen.thach@example.com', 'Thach Quyen', 'SG', NULL, '2026-08-19 15:00+00'),
  (34, 'tam.kha@example.com', 'Kha Tam', 'VN', 23, '2026-08-26 08:40+00'),
  (35, 'HOA.LE@example.com', 'Le Hoa', 'VN', NULL, '2026-09-02 11:30+00'),
  (36, 'tuan.giap@example.com', 'Giap Tuan', 'TH', 26, '2026-09-09 14:00+00'),
  (37, 'vy.ong@example.com', 'Ong Vy', NULL, NULL, '2026-09-16 09:10+00'),
  (38, 'hoa.le@Example.com', 'Le Thi Hoa', 'VN', 12, '2026-09-23 17:00+00'),
  (39, 'yen.nhu@example.com', 'Nhu Yen', NULL, NULL, '2026-10-01 10:00+00'),
  (40, 'zung.au@example.com', 'Au Zung', 'US', 28, '2026-10-08 13:30+00');

-- Wallets: users 1–36 have a VND wallet (id = user id); every 4th of them also a USD wallet (id 100 + user id).
-- Users 37–40 have no wallet.
INSERT INTO wallets (id, user_id, currency, balance)
SELECT g, g, 'VND', 0 FROM generate_series(1, 36) AS g;
INSERT INTO wallets (id, user_id, currency, balance)
SELECT 100 + g, g, 'USD', 0 FROM generate_series(4, 36, 4) AS g;

-- 180 transactions in October–November 2026 over wallets 1–30 (wallets 31–36 and some USD wallets have none).
INSERT INTO transactions (id, wallet_id, type, amount, status, created_at)
SELECT n,
       CASE WHEN n % 9 = 0 THEN 100 + 4 * (1 + n % 5) ELSE 1 + (n * 7) % 30 END,
       (ARRAY['deposit', 'deposit', 'withdraw', 'transfer_in', 'transfer_out', 'deposit', 'fee'])[1 + n % 7],
       CASE WHEN n % 7 = 6 THEN 1.50 ELSE (10 + (n * 37) % 190)::numeric END,
       CASE WHEN n % 11 = 0 THEN 'failed' WHEN n % 13 = 0 THEN 'pending' ELSE 'success' END,
       timestamptz '2026-10-01 08:00+00' + (n * interval '7 hours 20 minutes')
FROM generate_series(1, 180) AS n;

-- Double-posted transactions: same wallet, type, amount and time as an earlier row, a new id.
INSERT INTO transactions (id, wallet_id, type, amount, status, created_at)
SELECT 1000 + id, wallet_id, type, amount, status, created_at FROM transactions WHERE id IN (8, 22, 50, 51);
INSERT INTO transactions (id, wallet_id, type, amount, status, created_at)
SELECT 2000 + id, wallet_id, type, amount, status, created_at FROM transactions WHERE id = 8;

-- A few hand-written streaks of daily activity (the generated rows above are ~9 days apart per wallet).
-- Wallet 5: Nov 10–14 (generated id 142 fills Nov 13). Wallet 12: Nov 20–21, two rows on Nov 21.
-- Wallet 21: Oct 3–4 active, Oct 5 only a failed one (breaks the run), then Oct 6–7 (generated id 20 is on Oct 7).
-- Wallet 13: its only successful November row is on Nov 30, so `BETWEEN … '2026-11-30'` wrongly calls it idle.
INSERT INTO transactions (id, wallet_id, type, amount, status, created_at) VALUES
  (3001, 5, 'deposit', 50.00, 'success', '2026-11-10 09:00+00'),
  (3002, 5, 'withdraw', 20.00, 'success', '2026-11-11 23:30+00'),
  (3003, 5, 'fee', 1.50, 'success', '2026-11-12 00:15+00'),
  (3004, 5, 'deposit', 30.00, 'success', '2026-11-14 10:00+00'),
  (3005, 12, 'deposit', 80.00, 'success', '2026-11-20 08:00+00'),
  (3006, 12, 'withdraw', 15.00, 'success', '2026-11-21 08:00+00'),
  (3007, 12, 'fee', 1.50, 'success', '2026-11-21 08:05+00'),
  (3008, 21, 'deposit', 40.00, 'success', '2026-10-03 12:00+00'),
  (3009, 21, 'deposit', 25.00, 'success', '2026-10-04 12:00+00'),
  (3010, 21, 'withdraw', 90.00, 'failed', '2026-10-05 12:00+00'),
  (3011, 21, 'withdraw', 10.00, 'success', '2026-10-06 12:00+00'),
  (3012, 13, 'fee', 1.50, 'success', '2026-11-30 10:00+00');

-- Stored balance = sum of successful transactions (in minus out)...
UPDATE wallets w SET balance = COALESCE((
  SELECT sum(CASE WHEN t.type IN ('deposit', 'transfer_in') THEN t.amount ELSE -t.amount END)
  FROM transactions t WHERE t.wallet_id = w.id AND t.status = 'success'), 0);
-- ...except a few wallets that drifted (a bug in the old ledger code).
UPDATE wallets SET balance = balance + 25.00 WHERE id = 3;
UPDATE wallets SET balance = balance - 1.50 WHERE id = 17;
UPDATE wallets SET balance = 10.00 WHERE id = 34;

-- Orders 1–75, three orders share each timestamp; ids 13–15, 27, 44, 58, 59 and 71 were hard-deleted (gaps).
INSERT INTO orders (id, user_id, status, coupon_code, created_at)
SELECT n,
       1 + (n * 11) % 38,
       CASE WHEN n % 9 = 0 THEN 'cancelled' WHEN n % 10 = 0 THEN 'refunded' WHEN n % 7 = 0 THEN 'pending' ELSE 'paid' END,
       CASE WHEN n % 5 = 0 THEN 'SALE10' WHEN n % 6 = 0 THEN 'FREESHIP' END,
       timestamptz '2026-08-01 08:00+00' + (n / 3) * interval '4 days'
FROM generate_series(1, 75) AS n
WHERE n NOT IN (13, 14, 15, 27, 44, 58, 59, 71);

-- One to three lines per order; unit_price is the product price at order time.
INSERT INTO order_items (id, order_id, product_id, quantity, unit_price)
SELECT row_number() OVER (ORDER BY o.id, k), o.id, p.id, 1 + (o.id + k) % 3, p.price
FROM orders o
CROSS JOIN generate_series(1, 3) AS k
JOIN products p ON p.id = 1 + (o.id * 7 + k * 5) % 25
WHERE k <= 1 + o.id % 3;

-- Bank statement for October and November: one line per paid order, two hours after the order...
INSERT INTO bank_lines (id, order_ref, amount, paid_at)
SELECT row_number() OVER (ORDER BY o.id), o.id, sum(i.quantity * i.unit_price), o.created_at + interval '2 hours'
FROM orders o
JOIN order_items i ON i.order_id = o.id
WHERE o.status = 'paid' AND o.created_at >= '2026-10-01 00:00+00'
GROUP BY o.id, o.created_at;
-- ...except: orders 53 and 66 never got their money, order 55 is 10.00 short, order 61 was transferred twice in full,
-- order 65 came in two parts that add up, 58 was deleted, and 63 was cancelled after the customer paid.
DELETE FROM bank_lines WHERE order_ref IN (53, 66);
UPDATE bank_lines SET amount = amount - 10.00 WHERE order_ref = 55;
UPDATE bank_lines SET amount = amount - 20.00 WHERE order_ref = 65;
INSERT INTO bank_lines (id, order_ref, amount, paid_at)
SELECT 101, order_ref, amount, paid_at + interval '3 minutes' FROM bank_lines WHERE order_ref = 61;
INSERT INTO bank_lines (id, order_ref, amount, paid_at) VALUES
  (102, 65, 20.00, '2026-10-29 09:00+00'),
  (103, 58, 45.00, '2026-10-20 10:00+00'),
  (104, 63, 99.00, '2026-10-24 10:00+00');

-- One shipment per paid order; delivery takes 1 to 6 days, exactly 3 days happens, and a few are still on the way.
INSERT INTO shipments (id, order_id, carrier, shipped_at, delivered_at)
SELECT row_number() OVER (ORDER BY id), id,
       (ARRAY['FastShip', 'EcoPost', 'CityBike'])[1 + (id * 5 + id / 4) % 3],
       created_at + interval '1 day',
       CASE WHEN id % 11 IN (1, 5) THEN NULL ELSE created_at + interval '1 day' + (1 + (id * 5) % 6) * interval '1 day' END
FROM orders WHERE status = 'paid';

-- Stock moves. Kettle (14) dips below zero twice, Rice cooker (13) reaches exactly 0 and never goes below, Power bank (12)
-- goes below zero at a moment shared by two rows, Desk lamp (17) is sold before its first purchase is entered.
INSERT INTO stock_moves (id, product_id, quantity, reason, created_at) VALUES
  (1, 12, 20, 'purchase', '2026-11-02 08:00+00'),
  (2, 13, 10, 'purchase', '2026-11-02 08:00+00'),
  (3, 14, 6, 'purchase', '2026-11-02 08:00+00'),
  (4, 14, -4, 'sale', '2026-11-03 09:15+00'),
  (5, 13, -7, 'sale', '2026-11-03 10:00+00'),
  (6, 17, -2, 'sale', '2026-11-04 07:30+00'),
  (7, 14, -3, 'sale', '2026-11-04 11:20+00'),
  (8, 17, 15, 'purchase', '2026-11-04 16:00+00'),
  (9, 12, -12, 'sale', '2026-11-05 09:00+00'),
  (10, 14, 1, 'return', '2026-11-05 13:00+00'),
  (11, 13, -3, 'sale', '2026-11-06 08:45+00'),
  (12, 12, -8, 'sale', '2026-11-07 10:00+00'),
  (13, 12, -1, 'broken', '2026-11-07 10:00+00'),
  (14, 14, 10, 'purchase', '2026-11-08 08:00+00'),
  (15, 13, 5, 'purchase', '2026-11-09 08:00+00'),
  (16, 14, -12, 'sale', '2026-11-10 14:10+00'),
  (17, 12, 30, 'purchase', '2026-11-11 08:00+00'),
  (18, 14, 20, 'purchase', '2026-11-12 08:00+00'),
  (19, 17, -5, 'sale', '2026-11-12 09:40+00');

-- Meeting room bookings: back-to-back ones, one inside another, and the same hour in two rooms.
INSERT INTO bookings (id, room, user_id, starts_at, ends_at) VALUES
  (1, 'A', 1, '2026-11-16 02:00+00', '2026-11-16 03:00+00'),
  (2, 'A', 3, '2026-11-16 03:00+00', '2026-11-16 04:30+00'),
  (3, 'B', 5, '2026-11-16 02:30+00', '2026-11-16 05:00+00'),
  (4, 'A', 9, '2026-11-16 04:00+00', '2026-11-16 05:00+00'),
  (5, 'C', 11, '2026-11-16 05:00+00', '2026-11-16 06:00+00'),
  (6, 'B', 2, '2026-11-17 01:00+00', '2026-11-17 06:00+00'),
  (7, 'B', 7, '2026-11-17 02:00+00', '2026-11-17 03:00+00'),
  (8, 'A', 15, '2026-11-17 02:00+00', '2026-11-17 04:00+00'),
  (9, 'C', 16, '2026-11-17 02:30+00', '2026-11-17 03:30+00'),
  (10, 'C', 19, '2026-11-17 03:30+00', '2026-11-17 04:00+00'),
  (11, 'A', 21, '2026-11-18 07:00+00', '2026-11-18 08:00+00'),
  (12, 'A', 23, '2026-11-18 08:00+00', '2026-11-18 09:00+00'),
  (13, 'A', 25, '2026-11-18 07:00+00', '2026-11-18 08:00+00'),
  (14, 'B', 27, '2026-11-18 09:00+00', '2026-11-18 10:00+00');
