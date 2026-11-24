create table app_user (
    id            bigint generated always as identity primary key,
    google_sub    varchar(255) not null unique,
    email         varchar(320),
    name          varchar(255),
    avatar_url    varchar(2048),
    created_at    timestamptz  not null default now(),
    last_login_at timestamptz  not null default now()
);

create table user_progress (
    user_id    bigint primary key references app_user (id) on delete cascade,
    data       jsonb       not null,
    version    bigint      not null,
    updated_at timestamptz not null default now()
);

-- Spring Session JDBC (copied from spring-session-jdbc schema-postgresql.sql, v4.2)
create table spring_session (
    primary_id            char(36)     not null,
    session_id            char(36)     not null,
    creation_time         bigint       not null,
    last_access_time      bigint       not null,
    max_inactive_interval int          not null,
    expiry_time           bigint       not null,
    principal_name        varchar(100),
    constraint spring_session_pk primary key (primary_id)
);

create unique index spring_session_ix1 on spring_session (session_id);
create index spring_session_ix2 on spring_session (expiry_time);
create index spring_session_ix3 on spring_session (principal_name);

create table spring_session_attributes (
    session_primary_id char(36)     not null,
    attribute_name     varchar(200) not null,
    attribute_bytes    bytea        not null,
    constraint spring_session_attributes_pk primary key (session_primary_id, attribute_name),
    constraint spring_session_attributes_fk foreign key (session_primary_id)
        references spring_session (primary_id) on delete cascade
);
