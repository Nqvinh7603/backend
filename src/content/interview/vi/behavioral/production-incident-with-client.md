---
status: hidden
title: "Production gặp sự cố trong lúc làm việc với khách hàng: bạn báo tin, cập nhật và chốt sự cố với khách thế nào?"
level: senior
access: pro
order: 740
subtopic: ops-stories
tags: [incident, communication, stakeholder, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [incident-response-first-15-minutes, blameless-postmortem-action-items]
quiz:
  question: "Production lỗi, bạn chưa biết nguyên nhân. Khách hỏi tình hình. Nên trả lời thế nào?"
  options:
    - "Chưa nói gì cho tới khi tìm ra nguyên nhân gốc, để tránh báo sai"
    - "Báo ảnh hưởng, việc đang làm và giờ cập nhật tiếp theo, dù chưa biết nguyên nhân"
    - "Nói lỗi do nhà cung cấp cloud để khách bớt lo"
    - "Gửi log lỗi chi tiết cho khách tự đánh giá mức nghiêm trọng"
  answer: 1
  why: "Khách cần biết ảnh hưởng và lúc nào có tin tiếp, không cần nguyên nhân ngay. Im lặng làm mất tin tưởng; đoán bừa hay đổ lỗi càng tệ khi sai."
  wrong:
    - "Im lặng làm khách tự đoán điều tệ nhất và mất tin tưởng. Họ cần biết ảnh hưởng, chưa cần nguyên nhân."
    - "Chưa biết nguyên nhân mà nói vậy là đoán bừa và đổ lỗi. Sai thì mất uy tín hơn cả sự cố."
    - "Khách không đọc được log và không có nhiệm vụ đánh giá. Log còn có thể lộ dữ liệu nội bộ."
---

## Trả lời ngắn

Báo sớm dù chưa biết nguyên nhân: ai bị ảnh hưởng, đang làm gì, mấy giờ có tin tiếp. Xong thì gửi báo cáo ngắn.

```mermaid
flowchart TD
  A["Phát hiện sự cố"] --> B["Báo khách trong 15 phút"]
  B --> C["Cập nhật mỗi 30 phút"]
  C --> D["Báo đã khôi phục"]
  D --> E["Báo cáo sự cố trong 1–2 ngày"]
```

**3 ý phải nói:**

1. Báo sớm, không đợi nguyên nhân.
2. Cập nhật đúng hẹn, một đầu mối.
3. Báo cáo có việc phòng ngừa.

## 1. Tin nhắn lúc 10:05

Trang của khách không vào được từ 10:00. Năm phút sau team mới biết lỗi nằm ở server. Chừng đó đã đủ để nhắn:

> "Trang web không vào được từ 10:00, mọi người dùng đều bị. Bên em đã khoanh vùng ở server và đang rollback. 10:30 em cập nhật tiếp."

Khách đọc xong biết phải nói gì với sếp họ và khi nào có tin mới. Phần kỹ thuật bên trong ở câu [15 phút đầu của sự cố](https://steelreed.com/interview/behavioral/incident-response-first-15-minutes/).

## 2. Đến 10:30 vẫn chưa sửa xong

Vẫn nhắn đúng giờ, dù chỉ để nói đã rollback, trang chưa lên, 11:00 báo tiếp. Lỡ hẹn một lần là khách gọi thẳng cho người đang sửa.

## 3. Báo cáo gửi hôm sau

Một trang là đủ: dòng thời gian từ lúc phát hiện tới lúc khôi phục, nguyên nhân bằng lời thường, việc phòng ngừa kèm người làm và hạn.

## 4. Kể lại khi phỏng vấn

Lấy sự cố bạn thật sự có mặt, kể theo khung này:

> "Trang của khách sập trong giờ làm việc, em là đầu mối kỹ thuật. Vài phút sau em báo ảnh hưởng và hẹn giờ cập nhật, đồng nghiệp lo khôi phục. Trang chạy lại trong buổi sáng, hôm sau em gửi báo cáo, khách đồng ý thêm cảnh báo sớm."

## Câu hỏi nối tiếp

- **Lỗi do phía bạn thì sao?** Nhận thẳng, kèm việc sẽ làm. Để khách tự phát hiện thì khó nói hơn nhiều.
- **Khách gọi liên tục?** Chuyển hết về một đầu mối, để người sửa lỗi không bị ngắt.
- **Bẫy:** Hứa giờ khôi phục khi chưa biết nguyên nhân. Trễ giờ đó thì khách không tin các tin sau nữa.
