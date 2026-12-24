---
title: "Smoke test, sanity test và regression test khác nhau thế nào?"
level: junior
access: pro
order: 130
subtopic: manual-basics
tags: [smoke-test, sanity-test, regression-test, manual-testing]
posts: [lo-trinh-automation-test-java]
related: [bug-life-cycle-severity-priority, when-to-automate-vs-manual-testing, selenium-headless-ci-github-actions]
quiz:
  question: "Bản build mới vừa lên staging. Việc nên làm đầu tiên trước khi test chi tiết?"
  options:
    - "Smoke test vài luồng chính để xem bản build có dùng được không"
    - "Chạy toàn bộ regression 2.000 ca"
    - "Exploratory testing cả ngày"
    - "Performance test"
  answer: 0
  why: "Smoke test trả lời nhanh 'bản build có đáng test tiếp không': đăng nhập, mở trang chính, luồng mua hàng. Hỏng ở đây thì trả build về ngay, không phí thời gian chạy regression."
  wrong:
    - "Nếu build hỏng ngay ở đăng nhập thì 2.000 ca đỏ hàng loạt và mất nhiều giờ vô ích. Regression chạy sau khi smoke qua."
    - "Mất cả ngày mới biết build có dùng được không là quá chậm. Exploratory hợp khi build đã ổn."
    - "Đo hiệu năng trên một build chưa biết có chạy đúng chức năng không thì số đo không có nghĩa."
---

## Trả lời ngắn

**Smoke**: kiểm nhanh luồng chính, bản build có đáng test tiếp không. **Sanity**: kiểm hẹp quanh chỗ vừa sửa. **Regression**: chạy lại diện rộng để chắc phần cũ không hỏng.

| Loại | Phạm vi | Khi |
|---|---|---|
| Smoke | rộng, nông | mỗi bản build mới |
| Sanity | hẹp, sâu | sau khi sửa bug |
| Regression | rộng, sâu | trước release |

**3 ý phải nói:**

1. Smoke hỏng thì trả build ngay.
2. Sanity xác nhận bản sửa có lý.
3. Regression là ứng viên số một để tự động.

## 1. Ví dụ

Sửa xe: nổ máy được không (smoke); phanh vừa thay có ăn không (sanity); chạy một vòng kiểm cả đèn, còi, điều hoà (regression).

## 2. Trong một sprint

- Mỗi lần deploy staging: smoke 10–15 phút, tốt nhất tự động.
- Dev báo đã sửa bug: test lại bug (re-test) và sanity quanh đó.
- Trước release: regression, phần lặp lại tự động, phần còn lại manual theo rủi ro.

## Câu hỏi nối tiếp

- **Re-test khác regression?** Re-test kiểm đúng bug đã sửa; regression kiểm phần khác không bị kéo hỏng.
- **Regression quá dài thì sao?** Chọn theo rủi ro: vùng code đổi, tính năng tiền bạc, tự động phần lặp.
- **Bẫy:** coi smoke và sanity là một. Smoke nông và rộng, sanity hẹp và tập trung vào thay đổi.
