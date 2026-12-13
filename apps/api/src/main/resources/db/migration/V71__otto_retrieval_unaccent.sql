-- V71: better "Hỏi Otto" retrieval. Accent-insensitive keyword search ("khong chay" finds "không chạy") on reference
-- answers; titles are matched in the query (a few hundred short rows) and weighted far above the body.

-- unaccent is a trusted contrib extension (PG13+), like pg_trgm (V6).
create extension if not exists unaccent with schema public;

-- unaccent() is only STABLE (its dictionary could change), so a generated column cannot call it. This wrapper pins the
-- dictionary by schema and is declared IMMUTABLE (the usual pattern; the rules file does not change at runtime).
create or replace function public.f_unaccent(text) returns text
    language sql immutable parallel safe strict
    as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$;

alter table content_reference drop column tsv;
alter table content_reference
    add column tsv tsvector generated always as (to_tsvector('simple', public.f_unaccent(body))) stored;
create index content_reference_tsv_ix on content_reference using gin (tsv);
