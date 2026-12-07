-- Chương trình đóng góp, giai đoạn 1: thành viên gửi câu hỏi phỏng vấn thật hoặc bài viết (type POST mới) kèm chủ đề,
-- bối cảnh "bị hỏi ở đâu", tên ghi công (null = ẩn danh) và việc đồng ý điều khoản người đóng góp (phiên bản + lúc đồng
-- ý). Bài trong chương trình là dòng có terms_version. Duyệt nhận thì +30 ngày Pro (entitlement source CONTRIBUTION),
-- đúng một lần: rewarded_at đánh dấu đã thưởng. content_slug do quản trị điền sau khi nội dung đã vào repo.
alter table contribution drop constraint contribution_type_check;
alter table contribution add constraint contribution_type_check check (type in ('FEEDBACK', 'QUESTION', 'POST'));

alter table contribution drop constraint contribution_question_only_fields;
alter table contribution add constraint contribution_question_only_fields
    check (type in ('QUESTION', 'POST') or (level is null and answer is null));

-- Bài viết dài hơn câu trả lời: thân tới 20.000 ký tự (API chặn câu hỏi ở 8.000 như cũ).
alter table contribution drop constraint contribution_body_length;
alter table contribution add constraint contribution_body_length check (char_length(body) <= 20000);

alter table contribution
    add column topic             varchar(64),
    add column context           varchar(1000),
    add column credit_name       varchar(60),
    add column terms_version     varchar(16),
    add column terms_accepted_at timestamptz,
    add column content_slug      varchar(200),
    add column rewarded_at       timestamptz,
    add constraint contribution_terms_pair check ((terms_version is null) = (terms_accepted_at is null)),
    add constraint contribution_post_in_program check (type <> 'POST' or terms_version is not null);

-- Giới hạn "tối đa 5 bài chờ duyệt mỗi người" đếm theo chỉ mục này.
create index contribution_program_pending_ix on contribution (author_id)
    where status = 'PENDING' and terms_version is not null;

alter table entitlement drop constraint entitlement_source_check;
alter table entitlement add constraint entitlement_source_check
    check (source in ('MANUAL', 'INVITE', 'PAYMENT', 'REFERRAL', 'CONTRIBUTION'));
