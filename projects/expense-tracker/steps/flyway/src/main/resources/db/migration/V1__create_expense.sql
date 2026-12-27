create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
