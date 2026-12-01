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
---

## Trả lời ngắn

Ưu tiên là **giảm ảnh hưởng**, chưa phải tìm root cause: xác nhận phạm vi, mở kênh sự cố với **incident commander**, hỏi "**cái gì vừa thay đổi**", có thay đổi gần đây thì **rollback trước, điều tra sau**, và cập nhật stakeholder theo nhịp cố định.

```mermaid
flowchart TD
  A["Phút 0–3: xác nhận, tuyên bố"] --> R["Phút 3–5: IC, người debug"]
  R --> C["Phút 5–10: cái gì vừa đổi?"]
  C -->|"deploy gần đây"| B["Rollback"]
  B --> V["Phút 10–15: kiểm metric, báo cáo"]
```

**3 ý phải nói:**

1. **Khôi phục dịch vụ trước, hiểu nguyên nhân sau**; tuyên bố sự cố, mở kênh riêng.
2. **IC điều phối, không tự debug**; hỏi "cái gì vừa thay đổi", mặc định **rollback** nếu an toàn (không có migration phá tương thích ngược).
3. Kiểm mitigation **trên metric** (tỉ lệ 5xx, latency); cập nhật **theo nhịp cố định**: ảnh hưởng gì, đang làm gì, lần cập nhật tới lúc nào.

## 1. Phút 0–3: xác nhận và tuyên bố sự cố

- Alert có thật không? Xem dashboard: **endpoint nào, region nào, bao nhiêu % request**.
- Thật thì **tuyên bố sự cố** và mở kênh riêng, đừng xử lý rải rác trong chat chung.

## 2. Phút 3–5: phân vai

- **Incident commander (IC)**: điều phối, ra quyết định, liên lạc.
- **Người debug**: tìm nguyên nhân và thực hiện mitigation.
- IC **không tự debug**: lao vào debug thì mất bức tranh tổng thể và không còn ai điều phối.

## 3. Phút 5–10: tìm "cái gì vừa thay đổi"

| Thay đổi | Hành động đầu tiên |
|---|---|
| Deploy 20 phút trước | Rollback |
| Config, feature flag | Trả về giá trị cũ, tắt flag |
| Dependency lỗi | Bật fallback, circuit breaker |
| Traffic tăng vọt | Rate limit, scale out |

**Rollback hay fix forward?** Mặc định nghiêng về **rollback** vì bản cũ đã được kiểm chứng, miễn là rollback an toàn (không có migration phá tương thích ngược). Fix forward khi không rollback được (schema đã đổi, dữ liệu đã ghi theo format mới), hoặc bản sửa nhỏ, rõ ràng và pipeline nhanh.

## 4. Phút 10–15: kiểm tra và báo cáo

- Mitigation **có tác dụng trên metric** không (tỉ lệ 5xx, latency)?
- Gửi cập nhật ba ý: **đang ảnh hưởng gì, đang làm gì, lần cập nhật tới lúc nào**.

## 5. Câu trả lời mẫu (nói trong 1 phút)

> "Việc đầu tiên mình làm là xác nhận phạm vi trên dashboard rồi tuyên bố sự cố, mở kênh riêng. Mình nhận vai incident commander và giao một bạn debug. Thấy có deploy 15 phút trước, mình rollback ngay vì đó là nghi phạm rõ nhất; root cause để postmortem. Sau khi tỉ lệ 5xx về bình thường, mình gửi cập nhật cho stakeholder và hẹn mốc cập nhật tiếp theo."

## Câu hỏi nối tiếp

- **Log báo "Connection is not available, request timed out after 30000ms", có tăng pool không?** Chưa. Đó là Hikari hết connection; hỏi xem ai đang giữ connection (xem mục gập bên dưới).
- **Dependency chậm, client retry ồ ạt thì sao?** Đó là retry storm; xem mục gập bên dưới.
- **Điều gì làm câu trả lời ghi điểm?** Nói về giao tiếp với stakeholder và nhịp cập nhật, không chỉ phần kỹ thuật.
- **Bẫy:** "Phải hiểu nguyên nhân rồi mới hành động." Khôi phục trước, hiểu sau.

::::deep[Hai tình huống hay bị hỏi tiếp: Hikari hết connection và retry storm]
**"Connection is not available, request timed out after 30000ms"**: Hikari hết connection. Đừng vội tăng pool. Hỏi: connection đang bị ai giữ? Thường là query chậm (thiếu index, chờ lock), transaction giữ connection trong lúc gọi HTTP ra ngoài, hoặc rò connection. Xem `hikaricp_connections_pending`, slow query log, `pg_stat_activity`. Tăng pool có thể dồn thêm tải vào một DB đang quá tải.

**Retry storm**: khi dependency chậm, mọi client cùng retry làm tải nhân lên nhiều lần và dependency không hồi phục được. Phòng bằng exponential backoff có jitter, giới hạn số lần, retry budget, circuit breaker, và chỉ retry ở một tầng.
::::
