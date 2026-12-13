-- V74 (V73: consent source). Admin "Phỏng vấn với AI chấm": which member each AI usage belongs to.

-- Each grading call points at the session question it graded (per-question tokens and cost in the admin panel), and
-- every call keeps the member's tier at that moment. No foreign key on position: an item row may be gone (member
-- deleted the session) while the call stays for the spend totals.
alter table ai_call add column session_id bigint references ai_interview_session (id) on delete set null;
alter table ai_call add column position smallint;
alter table ai_call add column tier varchar(8) constraint ai_call_tier_check check (tier in ('FREE', 'PRO', 'MAX'));
create index ai_call_session_ix on ai_call (session_id) where session_id is not null;
-- Per-member usage over the last 30 days: one range scan by day, grouped by member.
create index ai_call_day_user_ix on ai_call (local_day, user_id) where user_id is not null;

-- A member deleting a session now wipes its questions, answers and grading but keeps a content-free row (time, tier,
-- level, topic), so the admin list shows "đã xoá bởi thành viên" next to the cost that session used. Deleting the
-- account still deletes everything (on delete cascade).
alter table ai_interview_session add column deleted_at timestamptz;

-- Backfill (data so far is small): tier of grading calls from the member's session open at the call, tier of chat
-- calls from the chat log row written in the same transaction (tier only, never the message text), and the session
-- question of answer calls from the item answered in the same transaction.
update ai_call c set tier = (
    select s.tier from ai_interview_session s
    where s.user_id = c.user_id and s.created_at <= c.created_at
    order by s.created_at desc limit 1)
where c.kind in ('ANSWER', 'FOLLOW') and c.user_id is not null;

update ai_call c set tier = (
    select m.tier from otto_message m
    where m.user_id = c.user_id and m.created_at between c.created_at - interval '10 seconds' and c.created_at + interval '10 seconds'
    order by abs(extract(epoch from m.created_at - c.created_at)) limit 1)
where c.kind = 'CHAT' and c.user_id is not null;

update ai_call c set session_id = m.session_id, position = m.position
from (
    select distinct on (c2.id) c2.id as call_id, i.session_id, i.position
    from ai_call c2
    join ai_interview_session s on s.user_id = c2.user_id
    join ai_interview_item i on i.session_id = s.id
    where c2.kind = 'ANSWER' and c2.outcome = 'OK' and i.answered_at is not null
      and i.answered_at between c2.created_at - interval '10 seconds' and c2.created_at + interval '10 seconds'
    order by c2.id, abs(extract(epoch from i.answered_at - c2.created_at))
) m
where c.id = m.call_id;
