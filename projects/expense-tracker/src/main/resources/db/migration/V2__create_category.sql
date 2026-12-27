create table category (
    id   bigint generated always as identity primary key,
    name varchar(50) not null
);

-- Expenses written before this migration keep category_id = null.
alter table expense add column category_id bigint references category (id);

create index expense_category_id_idx on expense (category_id);
