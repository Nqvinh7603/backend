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

Smoke xem bản build có đáng test tiếp không. Sanity kiểm quanh chỗ vừa sửa. Regression chạy lại diện rộng để chắc phần cũ không hỏng.

| Loại | Phạm vi | Khi |
|---|---|---|
| Smoke | rộng, nông | mỗi bản build mới |
| Sanity | hẹp, sâu | sau khi sửa bug |
| Regression | rộng, sâu | trước release |

**3 ý phải nói:**

1. Smoke hỏng thì trả build ngay.
2. Sanity xác nhận bản sửa có lý.
3. Regression là ứng viên số một để tự động.

## 1. Build mới, đăng nhập trả lỗi 500

Tester mở staging sau lần deploy sáng, đăng nhập và nhận lỗi 500. Buổi smoke dừng ở đó, build trả lại cho dev. Chạy tiếp 2.000 ca regression lúc này chỉ tốn giờ, vì ca nào cần đăng nhập cũng đỏ.

Smoke đi qua vài luồng chính như đăng nhập, mở trang chủ, mua một món. Giữ nó trong 10 tới 15 phút và cho máy chạy sau mỗi lần deploy.

## 2. Dev báo đã sửa lỗi mã giảm giá

Việc đầu tiên là làm lại đúng các bước trong bug report, gọi là re-test. Bug hết rồi thì làm sanity quanh đó: thử mã hết hạn, bấm áp dụng hai lần, gỡ mã ra xem tổng tiền có về như cũ. Chỉ phần giảm giá, nhưng thử kỹ.

## 3. Trước release thì kiểm cả phần không ai đụng tới

Sửa cách tính giảm giá có thể làm sai hoá đơn hoặc tiền hoàn. Regression bắt những chỗ bị kéo hỏng như vậy. Các ca này release nào cũng lặp lại nên đáng tự động trước.

## Câu hỏi nối tiếp

- **Re-test khác regression?** Re-test kiểm đúng bug đã sửa; regression kiểm phần khác không bị kéo hỏng.
- **Regression quá dài thì sao?** Chọn theo rủi ro: vùng code vừa đổi và tính năng dính tới tiền chạy trước, phần lặp lại thì tự động.
- **Bẫy:** Nhiều người coi smoke và sanity là một. Làm thế thì bản sửa chỉ được lướt qua, lỗi sát chỗ vừa sửa dễ lọt.
