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

Báo **sớm**, kể cả khi chưa biết nguyên nhân: **ảnh hưởng, việc đang làm, giờ cập nhật tiếp**. Giữ **nhịp cập nhật cố định**, chốt bằng **báo cáo sự cố** ngắn.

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

## 1. Tin đầu tiên gồm gì?

Giống chuyến bay bị trễ: hành khách cần biết trễ bao lâu và khi nào có thông báo mới, chưa cần biết hỏng bộ phận nào.

- **Ảnh hưởng**: tính năng nào, ai bị, từ lúc nào.
- **Đang làm gì**: ví dụ đang rollback.
- **Giờ cập nhật tiếp**, và giữ đúng giờ đó.

Phần xử lý kỹ thuật bên trong ở câu [15 phút đầu của sự cố](https://steelreed.com/interview/behavioral/incident-response-first-15-minutes/).

## 2. Câu trả lời mẫu?

> **S**: trang web của khách không vào được trong giờ làm việc. **T**: tôi là đầu mối kỹ thuật. **A**: vài phút sau tôi nhắn: "trang đang lỗi, đã khoanh vùng ở server, cập nhật lúc 10:30"; đồng nghiệp khôi phục, tôi giữ nhịp cập nhật. **R**: dịch vụ chạy lại trong buổi sáng; hôm sau tôi gửi báo cáo, khách đồng ý thêm cảnh báo sớm.

## 3. Báo cáo sự cố cho khách viết gì?

Dòng thời gian (phát hiện, khôi phục), nguyên nhân bằng lời thường, việc phòng ngừa có người làm và hạn.

## Câu hỏi nối tiếp

- **Lỗi do phía bạn?** Nhận thẳng, kèm việc sẽ làm; né tránh mất tin hơn là lỗi.
- **Khách gọi liên tục?** Một đầu mối trả lời, người sửa lỗi không bị ngắt.
- **Bẫy:** im lặng tới khi sửa xong, hoặc hứa giờ khôi phục khi chưa biết nguyên nhân.
