create table app_user (
    id            bigint generated always as identity primary key,
    email         varchar(254) not null unique,
    password_hash varchar(255) not null
);
