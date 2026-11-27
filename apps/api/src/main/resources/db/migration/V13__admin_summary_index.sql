-- Admin overview: "new users in the last 7 days" (GET /api/admin/summary) counts by signup time.
create index app_user_created_ix on app_user (created_at);
