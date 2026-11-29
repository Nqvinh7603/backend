-- Tiền là số nguyên đồng (bigint): VND không có đơn vị lẻ.

-- Đứng thay wallet-service: số dư và các lần trừ tiền, mỗi lần một key duy nhất.
create table wallet_account (
    id      bigint generated always as identity primary key,
    balance bigint not null check (balance >= 0)
);

create table wallet_debit (
    idem_key   text primary key,
    account_id bigint      not null references wallet_account (id),
    amount     bigint      not null check (amount > 0),
    created_at timestamptz not null default now()
);

create table credit_line (
    account_id   bigint primary key references wallet_account (id),
    credit_limit bigint not null check (credit_limit >= 0),
    used         bigint not null default 0 check (used >= 0 and used <= credit_limit)
);

create table purchase (
    id           bigint generated always as identity primary key,
    account_id   bigint      not null references credit_line (account_id),
    amount       bigint      not null check (amount > 0),
    installments int         not null check (installments between 2 and 12),
    purchased_at timestamptz not null
);

create table installment (
    id          bigint generated always as identity primary key,
    purchase_id bigint      not null references purchase (id),
    seq         int         not null,
    amount      bigint      not null check (amount > 0),
    due_date    date        not null,
    status      text        not null default 'DUE',
    paid_at     timestamptz,
    unique (purchase_id, seq)
);

create index installment_collectable_idx on installment (due_date) where status in ('DUE', 'OVERDUE');
