---
title: "API trả 5xx tăng đột biến. Bạn làm gì trong 15 phút đầu?"
level: senior
access: pro
order: 110
tags: [incident, on-call, rollback]
posts: [xu-ly-su-co-va-postmortem]
related: [blameless-postmortem-action-items, deadline-pressure-estimate-communication]
---

## Trả lời ngắn

Ưu tiên là giảm ảnh hưởng, không phải tìm root cause. Mình xác nhận phạm vi bằng dashboard, mở kênh sự cố và chỉ định incident commander, kiểm tra "cái gì vừa thay đổi" (deploy, config, feature flag, traffic, dependency), và nếu có thay đổi gần đây thì rollback trước rồi điều tra sau. Song song, cập nhật trạng thái cho stakeholder theo nhịp cố định.

## Giải thích sâu

### 15 phút đầu
- **Phút 0–3**: xác nhận alert là thật, phạm vi: endpoint nào, region nào, bao nhiêu % request. Tuyên bố sự cố, mở kênh riêng.
- **Phút 3–5**: phân vai. Incident commander điều phối, ra quyết định, liên lạc; người khác debug. IC không tự debug vì sẽ mất bức tranh tổng thể và không ai điều phối.
- **Phút 5–10**: tìm thay đổi gần nhất. Deploy 20 phút trước? → rollback. Dependency lỗi? → bật fallback, circuit breaker, tắt feature flag.
- **Phút 10–15**: kiểm tra mitigation có tác dụng trên metric; gửi cập nhật "đang ảnh hưởng gì, đang làm gì, cập nhật tiếp lúc nào".

### Rollback hay fix forward
Rollback khi có thay đổi gần đây là nghi phạm và rollback an toàn (không có migration không tương thích ngược). Fix forward khi rollback không khả thi (schema đã đổi, dữ liệu đã ghi theo format mới) hoặc bản sửa nhỏ, rõ ràng và pipeline nhanh. Mặc định nghiêng về rollback vì nó đã được kiểm chứng.

### Ví dụ: "Connection is not available, request timed out after 30000ms"
Đây là Hikari hết connection. Đừng vội tăng pool. Hỏi: connection đang bị giữ bởi ai? Thường là query chậm (thiếu index, lock), transaction giữ connection trong khi gọi HTTP ra ngoài, hoặc rò connection. Xem `hikaricp_connections_pending`, slow query log, `pg_stat_activity`. Tăng pool có thể dồn thêm tải vào DB đang quá tải.

### Retry storm
Khi dependency chậm, mọi client cùng retry làm tải nhân lên nhiều lần và dependency không hồi phục được. Phòng bằng exponential backoff có jitter, giới hạn số lần, retry budget, circuit breaker, và chỉ retry ở một tầng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu mẫu: "Mình rollback trước vì deploy 15 phút trước là nghi phạm rõ nhất; root cause để postmortem."
- Ý ghi điểm: nói về giao tiếp với stakeholder và nhịp cập nhật, không chỉ phần kỹ thuật.
- **Hiểu lầm thường gặp:** phải hiểu nguyên nhân rồi mới hành động. Khôi phục dịch vụ trước, hiểu sau.
