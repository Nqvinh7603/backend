-- V30. Expand-only. One-time notice "your name and avatar are on the leaderboard": the member's dismissal, kept
-- server-side so it follows them across devices. Null = not dismissed yet.
alter table app_user add column leaderboard_notice_dismissed_at timestamptz;
