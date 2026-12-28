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

Giảm ảnh hưởng trước, tìm nguyên nhân gốc sau. Xác nhận phạm vi, hỏi cái gì vừa đổi, có deploy gần đây thì rollback.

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

## 1. Phút 0–5: xác nhận sự cố, chia vai

Ba phút đầu dùng để xác nhận trên dashboard: bao nhiêu phần trăm request lỗi, endpoint nào, bắt đầu từ lúc nào. Lỗi thật thì tuyên bố sự cố và mở kênh chat riêng.

Tiếp theo là chia vai. Một người làm incident commander (IC), lo điều phối và báo cáo, người khác debug. Ôm cả hai thì việc nào cũng dở dang.

## 2. Phút 5–10: rollback bản deploy gần đây

Tới phút thứ năm thì hỏi cái gì vừa đổi: code, config, feature flag, dịch vụ phụ thuộc, lượng truy cập. Nếu có bản deploy mười phút trước, không kèm migration, thì rollback luôn.

Có migration không tương thích ngược thì khác, bản cũ chạy trên schema mới có thể hỏng nặng hơn. Lúc đó tắt tính năng bằng feature flag hoặc sửa tiến. Còn nếu dịch vụ ngoài chết thì bật đường dự phòng và giảm tải.

## 3. Phút 10–15: kiểm metric, báo stakeholder

Lệnh rollback chạy xong chưa chắc user đã hết lỗi. Xem 5xx về mức thường ngày rồi mới báo là ổn.

Tin cho stakeholder gồm ảnh hưởng tới ai, đang làm gì và lần cập nhật tới lúc nào, gửi đều mỗi 15–30 phút. Ghi mốc giờ từng việc ngay lúc làm để viết postmortem.

## Câu hỏi nối tiếp

- **Không có thay đổi nào gần đây?** Xem dịch vụ phụ thuộc, lượng truy cập bất thường, tài nguyên (DB connection, đĩa đầy).
- **Khi nào gọi thêm người?** Sớm; gọi thừa rẻ hơn gọi muộn.
- **Bẫy:** Mải đọc log cho ra nguyên nhân gốc trong khi rollback được ngay. Bạn hiểu lỗi thêm nửa tiếng thì user cũng chịu lỗi thêm nửa tiếng.
