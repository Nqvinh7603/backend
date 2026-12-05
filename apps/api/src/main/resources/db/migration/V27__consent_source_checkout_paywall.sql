-- Đồng ý nhận email ưu đãi giờ còn hỏi ở trang thanh toán (/me/pro) và dưới khung khoá Pro.
alter table app_user drop constraint app_user_marketing_consent_source_check;
alter table app_user add constraint app_user_marketing_consent_source_check
    check (marketing_consent_source in ('signup', 'prompt', 'checkout', 'paywall', 'settings'));
