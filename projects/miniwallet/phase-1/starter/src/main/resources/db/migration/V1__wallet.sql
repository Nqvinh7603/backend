create table account (
    id         bigint generated always as identity primary key,
    owner      text           not null,
    currency   text           not null default 'VND',
    balance    numeric(19, 2) not null check (balance >= 0),
    created_at timestamptz    not null default now()
);

create table transfer (
    id              bigint generated always as identity primary key,
    from_account_id bigint         not null references account (id),
    to_account_id   bigint         not null references account (id),
    amount          numeric(19, 2) not null check (amount > 0),
    status          text           not null,
    created_at      timestamptz    not null default now()
);

create table ledger_entry (
    id            bigint generated always as identity primary key,
    account_id    bigint         not null references account (id),
    transfer_id   bigint         not null references transfer (id),
    amount        numeric(19, 2) not null,
    balance_after numeric(19, 2) not null,
    created_at    timestamptz    not null default now()
);
