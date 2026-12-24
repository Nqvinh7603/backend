---
title: "API trả 5xx tăng đột biến. Bạn làm gì trong 15 phút đầu?"
level: senior
access: pro
order: 420
subtopic: incidents
tags: [incident, on-call, rollback]
posts: [xu-ly-su-co-va-postmortem]
related: [blameless-postmortem-action-items, deadline-pressure-estimate-communication]
quiz:
  question: "Tỉ lệ 5xx tăng vọt 10 phút sau một lần deploy (không có migration). Việc nên làm trước tiên?"
  options:
    - "Đọc log tìm root cause trước khi đụng vào gì"
    - "Rollback, xác nhận 5xx giảm trên metric, điều tra sau"
    - "Viết hotfix rồi deploy tiếp lên trên bản lỗi"
    - "Chờ xem lỗi có tự hết không rồi mới báo ai"
  answer: 1
  why: "Khôi phục dịch vụ trước, hiểu nguyên nhân sau: có thay đổi gần đây và rollback an toàn thì rollback. Đi tìm root cause trước để người dùng chịu lỗi lâu hơn."
  wrong:
    - "Người dùng tiếp tục gặp 5xx trong lúc bạn đọc log. Đã có nghi phạm rõ là bản deploy, rollback trước."
    - "Viết hotfix dưới áp lực vừa lâu vừa dễ sai thêm, trong khi rollback đưa về bản đã chạy ổn."
    - "Lỗi do deploy hiếm khi tự hết. Chờ và không báo làm sự cố kéo dài và người khác không kịp hỗ trợ."
---

## Trả lời ngắn

Ưu tiên **giảm ảnh hưởng**, chưa tìm nguyên nhân gốc: xác nhận phạm vi, hỏi "**cái gì vừa thay đổi**". Có deploy gần đây thì **rollback trước, điều tra sau**.

```mermaid
flowchart TD
  A["Phút 0–3: xác nhận, tuyên bố"] --> R["Phút 3–5: IC, người debug"]
  R --> C["Phút 5–10: cái gì vừa đổi?"]
  C -->|"deploy gần đây"| B["Rollback"]
  B --> V["Phút 10–15: kiểm metric, báo cáo"]
```

**3 ý phải nói:**

1. Khôi phục trước, tìm nguyên nhân sau.
2. Hỏi cái gì vừa thay đổi.
3. Cập nhật theo nhịp cố định.

## 1. Phút 0–5 làm gì?

Giống đội cứu hoả: dập lửa trước, điều tra nguyên nhân cháy sau.
- **Xác nhận** trên dashboard: 5xx bao nhiêu %, endpoint nào, từ lúc nào.
- **Tuyên bố sự cố**, mở kênh riêng.
- Chia vai: **incident commander** (IC) điều phối và báo cáo, người khác debug. Một người không làm cả hai.

## 2. Phút 5–10 tìm gì?

Hỏi "**cái gì vừa thay đổi**": deploy, config, feature flag, dịch vụ phụ thuộc, lượng truy cập.
- 5xx tăng 10 phút sau deploy, không có migration: **rollback** ngay.
- Có migration không tương thích ngược: rollback có thể hỏng thêm; tắt bằng feature flag hoặc sửa tiến.
- Dịch vụ ngoài chết: bật đường dự phòng, giảm tải.

## 3. Phút 10–15 thì sao?

- **Kiểm metric**: 5xx đã giảm thật chưa, không chỉ "đã rollback".
- **Báo stakeholder** theo nhịp cố định (15–30 phút): ảnh hưởng, đang làm gì, lần cập nhật tới lúc nào.
- Ghi timeline để viết postmortem.

## Câu hỏi nối tiếp

- **Không có thay đổi nào gần đây?** Xem dịch vụ phụ thuộc, lượng truy cập bất thường, tài nguyên (DB connection, đĩa đầy).
- **Khi nào gọi thêm người?** Sớm; gọi thừa rẻ hơn gọi muộn.
- **Bẫy:** đọc log tìm nguyên nhân gốc trước khi đụng vào gì, để người dùng chịu lỗi lâu hơn.
