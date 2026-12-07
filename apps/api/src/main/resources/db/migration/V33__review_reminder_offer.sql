-- Nhắc lịch ôn qua email, thẻ ưu đãi Pro ở Hôm nay (07/12/2026). Expand-only: bảng mới, thêm một giá trị nguồn đồng ý;
-- image API cũ vẫn ghi 'signup' được (blue-green an toàn).

-- Ô đăng ký giờ ghi "Nhắc tôi lịch ôn và gửi ưu đãi qua email": nguồn mới 'signup_reminder' để biết người dùng đã đồng
-- ý với câu chữ nào. 'signup' = đồng ý trước 07/12/2026 với câu "voucher, ưu đãi Pro và bài mới".
alter table app_user drop constraint app_user_marketing_consent_source_check;
alter table app_user add constraint app_user_marketing_consent_source_check
    check (marketing_consent_source in ('signup', 'signup_reminder', 'prompt', 'checkout', 'paywall', 'settings'));

-- Một dòng mỗi email nhắc ôn đã xếp hàng: khoá (người, ngày Việt Nam) giữ đúng một email mỗi ngày, kể cả khi hai bản
-- API chạy cùng lúc. Dòng cũ hơn 60 ngày bị job xoá.
create table review_reminder_sent (
    user_id   bigint      not null references app_user (id) on delete cascade,
    day       date        not null,
    due_count int         not null constraint review_reminder_due_positive check (due_count > 0),
    sent_at   timestamptz not null default now(),
    primary key (user_id, day)
);

create index review_reminder_sent_at_ix on review_reminder_sent (sent_at);

-- Thẻ ưu đãi Pro ở Hôm nay: người dùng bấm đóng thì không hiện lại cho đúng ưu đãi đó (voucher:<mã> hoặc
-- promo:<gói>:<ngày hết>); ưu đãi mới có khoá khác nên hiện lại.
create table pro_offer_dismissal (
    user_id      bigint      not null references app_user (id) on delete cascade,
    offer_key    varchar(48) not null,
    dismissed_at timestamptz not null default now(),
    primary key (user_id, offer_key)
);
