---
title: "Read-through, write-through, write-back và write-around khác nhau thế nào?"
level: mid
access: free
order: 50
tags: [write-through, write-back, cache-patterns]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, redis-counters-at-scale]
---

## Trả lời ngắn

Read-through: cache tự nạp từ DB khi miss, ứng dụng chỉ nói chuyện với cache. Write-through: ghi vào cache và DB đồng bộ, xong cả hai mới trả về. Write-back (write-behind): chỉ ghi cache, DB được cập nhật bất đồng bộ theo lô sau đó. Write-around: ghi thẳng DB, bỏ qua cache, để lần đọc sau nạp lại.

## Giải thích sâu

| Chiến lược | Latency ghi | Nhất quán | Rủi ro |
|---|---|---|---|
| Write-through | Cao (2 lần ghi) | Cache luôn mới | Cache chứa cả dữ liệu không ai đọc |
| Write-back | Rất thấp | DB trễ hơn cache | Mất dữ liệu nếu cache chết trước khi flush |
| Write-around | Bằng ghi DB | Đọc sau ghi sẽ miss | Hợp dữ liệu ghi nhiều, ít đọc lại |
| Cache-aside (xoá key) | Bằng ghi DB | Cửa sổ cũ nhỏ | Race giữa reader và writer |

Read-through và write-through thường đi cùng nhau khi có một lớp cache "thông minh" (ví dụ Caffeine `LoadingCache`, Hazelcast/Coherence với `MapStore`), còn với Redis thì ứng dụng hầu như luôn làm cache-aside vì Redis không tự biết đọc DB.

Write-back đáng giá khi lượng ghi quá lớn để DB chịu từng lần: bộ đếm like/view, số liệu analytics, vị trí GPS. Bạn gộp nhiều thay đổi thành một lần ghi DB mỗi vài giây. Đổi lại, cần chấp nhận mất một phần dữ liệu khi crash (hoặc dùng hàng đợi bền như Kafka thay vì RAM) và phải xử lý thứ tự, idempotency khi flush.

Write-through không giải quyết hết vấn đề nhất quán: nếu ghi DB thành công mà ghi cache lỗi (hoặc ngược lại), bạn vẫn lệch. Vì vậy nhiều đội chọn cache-aside + xoá key + TTL làm mặc định.

## Mẹo trả lời / Câu hỏi nối tiếp

- Gắn mỗi chiến lược với ví dụ thật: write-back cho counter, write-around cho log/audit, write-through cho config đọc rất nhiều.
- Hỏi tiếp: write-back thì làm sao không mất dữ liệu? Trả lời: flush định kỳ + AOF, hoặc đẩy sự kiện vào Kafka và để consumer ghi DB.
- Ý Senior: chọn theo tỉ lệ đọc/ghi và mức chịu mất dữ liệu, không theo "pattern nào xịn hơn".
- **Hiểu lầm thường gặp:** write-through đảm bảo cache và DB luôn khớp. Hai lần ghi không nằm trong một transaction nên vẫn có thể lệch.
