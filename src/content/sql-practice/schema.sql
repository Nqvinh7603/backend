-- MiniWallet shop: sample schema for the SQL practice exercises (apps/web /practice/sql/).
-- Loaded into a fresh PGlite (PostgreSQL in WASM) in the browser before every run. Keep it plain PostgreSQL.

CREATE TABLE categories (
  id        int PRIMARY KEY,
  name      text NOT NULL,
  parent_id int REFERENCES categories (id)          -- NULL = top-level category
);

CREATE TABLE products (
  id          int PRIMARY KEY,
  category_id int REFERENCES categories (id),        -- NULL = not categorised yet
  name        text NOT NULL,
  price       numeric(12, 2) NOT NULL,
  active      boolean NOT NULL DEFAULT true
);

CREATE TABLE users (
  id          int PRIMARY KEY,
  email       text NOT NULL,                         -- not unique: a few duplicates differ only in case
  full_name   text NOT NULL,
  country     text,                                  -- NULL = never filled in
  referred_by int REFERENCES users (id),             -- NULL = signed up on their own
  created_at  timestamptz NOT NULL
);

CREATE TABLE wallets (
  id       int PRIMARY KEY,
  user_id  int NOT NULL REFERENCES users (id),
  currency text NOT NULL,                            -- 'VND' or 'USD'
  balance  numeric(14, 2) NOT NULL                   -- stored balance; should equal the sum of successful transactions
);

CREATE TABLE transactions (
  id         int PRIMARY KEY,
  wallet_id  int NOT NULL REFERENCES wallets (id),
  type       text NOT NULL,                          -- deposit | withdraw | transfer_in | transfer_out | fee
  amount     numeric(14, 2) NOT NULL,                -- always positive; the type says the direction
  status     text NOT NULL,                          -- success | failed | pending
  created_at timestamptz NOT NULL
);

CREATE TABLE orders (
  id          int PRIMARY KEY,                       -- ids have gaps: some orders were hard-deleted
  user_id     int NOT NULL REFERENCES users (id),
  status      text NOT NULL,                         -- paid | pending | cancelled | refunded
  coupon_code text,                                  -- NULL = no coupon
  created_at  timestamptz NOT NULL                   -- several orders share the same timestamp
);

CREATE TABLE order_items (
  id         int PRIMARY KEY,
  order_id   int NOT NULL REFERENCES orders (id),
  product_id int NOT NULL REFERENCES products (id),
  quantity   int NOT NULL,
  unit_price numeric(12, 2) NOT NULL                 -- price at the time of the order
);
