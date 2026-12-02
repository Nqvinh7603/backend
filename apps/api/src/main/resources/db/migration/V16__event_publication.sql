-- Spring Modulith event publication registry (schema v2, PostgreSQL), 02/12/2026. An event one module hands to another
-- (invite accepted → Pro grant, order paid → mail) is written here in the same transaction as the change that raised
-- it, marked complete once the listener's own transaction commits, and republished on restart if it never did.
create table event_publication (
    id                     uuid                     not null primary key,
    listener_id            text                     not null,
    event_type             text                     not null,
    serialized_event       text                     not null,
    publication_date       timestamp with time zone not null,
    completion_date        timestamp with time zone,
    status                 text,
    completion_attempts    int,
    last_resubmission_date timestamp with time zone
);

create index event_publication_serialized_event_hash_idx on event_publication using hash (serialized_event);
create index event_publication_by_completion_date_idx on event_publication (completion_date);
