-- Lời mời "1 câu phỏng vấn mỗi tuần" (13/12/2026): mỗi chỗ đặt một nguồn đồng ý riêng, để trang Email biết chỗ nào hiệu quả.
alter table app_user drop constraint app_user_marketing_consent_source_check;
alter table app_user add constraint app_user_marketing_consent_source_check
    check (marketing_consent_source in ('signup', 'signup_reminder', 'prompt', 'checkout', 'paywall', 'settings',
                                        'level_test', 'ai_grade', 'otto', 'daily'));
