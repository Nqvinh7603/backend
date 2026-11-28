---
title: "Làm sao giữ cache nhất quán với DB khi xoá cache thất bại hoặc có race giữa reader và writer?"
level: senior
access: pro
order: 140
tags: [consistency, invalidation, cdc]
posts: [cache-aside-va-invalidation]
related: [cache-invalidation-delete-vs-update, cache-aside-pattern, multi-level-cache-local-redis]
---

## Trả lời ngắn

**Không có nhất quán mạnh** giữa cache và DB mà không trả giá lớn, nên mục tiêu là **nhất quán cuối cùng có giới hạn thời gian**. Đưa invalidation ra khỏi luồng request: dùng **outbox hoặc CDC** (Debezium đọc binlog) để xoá key **có retry**, luôn có **TTL làm lưới an toàn**, và chặn race "reader chậm nạp giá trị cũ" bằng **version hoặc lease**.

## 1. Xoá cache thất bại thì sao?

Ghi DB thành công rồi `DEL` lỗi (Redis timeout, pod chết): cache cũ sống tới hết TTL.

| Mức | Cách | Đánh giá |
|---|---|---|
| 1 | Retry tại chỗ | Không đủ, process có thể chết |
| 2 | Sự kiện invalidation vào **outbox** trong cùng transaction, worker xoá có retry | Bền |
| 3 | **CDC**: Debezium đọc binlog/WAL → Kafka → consumer xoá key | Bắt được mọi đường ghi, kể cả script tay |

## 2. Đã xoá sau commit mà vẫn thấy dữ liệu cũ?

Nghi theo thứ tự:

1. **Reader đọc read replica bị lag** rồi nạp lại giá trị cũ (rất hay gặp).
2. **Local cache** (Caffeine) ở từng pod chưa được invalidate.
3. **Xoá sai key** (lệch format, thiếu prefix tenant).
4. **Luồng khác** đang update cache bằng dữ liệu cũ.
5. **CDN/HTTP cache** phía trước.

## 3. Race "reader chậm" xảy ra thế nào?

Reader đọc DB (v1) → writer commit v2 và xoá key → reader set v1. Cache giữ v1 tới hết TTL.

- **Version**: lưu kèm `version`/`updated_at`, set bằng Lua **chỉ khi version mới hơn**.
- **Lease** (kiểu Memcache của Facebook): khi miss, cache cấp lease token; lệnh xoá làm lease mất hiệu lực, set bằng lease cũ bị từ chối.
- **Delayed double delete**: xoá lần hai sau khoảng lớn hơn thời gian đọc DB. Đơn giản, nhưng chỉ giảm xác suất.

## Tóm tắt

- Mục tiêu: nhất quán cuối cùng có giới hạn.
- Xoá qua outbox hoặc CDC, có retry.
- TTL luôn có làm lưới an toàn.
- Replica lag là nguyên nhân dữ liệu cũ hay gặp nhất.
- Chặn reader chậm bằng version hoặc lease.

## Câu hỏi nối tiếp

- **Hỏi lại gì trước khi thiết kế?** Dữ liệu cũ bao lâu là chấp nhận được: giá sản phẩm 5 giây khác số dư tài khoản.
- **Đọc-sau-ghi cho chính người vừa ghi?** Đọc thẳng primary cho người đó; định kỳ so mẫu cache với DB để biết tỉ lệ lệch thật.
- **Bẫy:** "Xoá cache và ghi DB trong cùng `@Transactional` là atomic." Redis không tham gia transaction của DB.
