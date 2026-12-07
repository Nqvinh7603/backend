-- Màn Quản trị → Email (07/12/2026).

-- Bật/tắt từng loại email tự động. Không có dòng = mặc định của loại đó (MailAutomation.defaultEnabled: bản tin tuần
-- tắt, còn lại bật). Mail xác thực, xoá tài khoản, thông báo Pro không có công tắc; chiến dịch gửi tay.
create table mail_automation (
    key        varchar(32) primary key,
    enabled    boolean     not null,
    updated_at timestamptz not null default now(),
    updated_by bigint references app_user (id) on delete set null
);

-- Chiến dịch: bản tin bài mới thành một loại chiến dịch (POST), thêm Ưu đãi (OFFER) và Thông báo (ANNOUNCEMENT).
-- Có nháp, hẹn giờ (giờ Việt Nam, CampaignJob mỗi phút), đang gửi (hàng đợi đi dần dưới trần gửi hàng loạt mỗi ngày),
-- đã gửi, đã huỷ. content/audience là JSON của CampaignContent / CampaignAudience. post_slug chỉ có ở POST (một bài
-- chỉ báo một lần, unique như trước).
alter table newsletter_campaign rename to mail_campaign;
alter table mail_campaign rename constraint newsletter_campaign_slug_uq to mail_campaign_slug_uq;
alter table mail_campaign alter column post_slug drop not null;
alter table mail_campaign alter column post_url drop not null;
alter table mail_campaign alter column recipients set default 0;
alter table mail_campaign
    add column type         varchar(16)  not null default 'POST'
        constraint mail_campaign_type_check check (type in ('POST', 'OFFER', 'ANNOUNCEMENT')),
    add column status       varchar(16)  not null default 'DRAFT'
        constraint mail_campaign_status_check check (status in ('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'CANCELLED')),
    add column name         varchar(200),
    add column content      jsonb,
    add column audience     jsonb,
    add column scheduled_at timestamptz,
    add column started_at   timestamptz,
    add column cancelled_at timestamptz,
    add column updated_at   timestamptz  not null default now(),
    add column note         varchar(300);
update mail_campaign set status = case when finished_at is null then 'SENDING' else 'SENT' end,
                         started_at = created_at, name = title;
create index mail_campaign_due_ix on mail_campaign (scheduled_at) where status = 'SCHEDULED';
create index mail_campaign_created_ix on mail_campaign (created_at desc, id desc);

-- Ai đã nhận chiến dịch nào (cho kết quả: tắt nhận, đơn Pro trong 7 ngày), giữ lâu hơn hộp thư đi (40 ngày).
alter table marketing_send add column campaign_id bigint references mail_campaign (id) on delete set null;
create index marketing_send_campaign_ix on marketing_send (campaign_id) where campaign_id is not null;

-- Bản tin tuần (tối thứ Hai): mỗi người tối đa một lần mỗi tuần.
create table weekly_digest_sent (
    user_id bigint      not null references app_user (id) on delete cascade,
    week    date        not null,
    sent_at timestamptz not null default now(),
    primary key (user_id, week)
);
create index weekly_digest_sent_at_ix on weekly_digest_sent (sent_at);
