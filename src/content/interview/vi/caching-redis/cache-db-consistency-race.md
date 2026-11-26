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

Không thể có nhất quán mạnh giữa cache và DB mà không trả giá lớn, nên mục tiêu là nhất quán cuối cùng có giới hạn thời gian. Đưa việc invalidation ra khỏi luồng request: dùng outbox hoặc CDC (Debezium đọc binlog) để xoá key có retry, luôn có TTL làm lưới an toàn, và chặn race "reader chậm nạp giá trị cũ" bằng version hoặc lease.

## Giải thích sâu

### Xoá cache thất bại

Ghi DB thành công rồi `DEL` lỗi (Redis timeout, pod chết) thì cache cũ tồn tại đến hết TTL. Các mức xử lý:

1. Retry tại chỗ: không đủ, process có thể chết.
2. Ghi sự kiện invalidation vào outbox trong cùng transaction, worker đọc và xoá có retry.
3. CDC: Debezium đọc binlog/WAL, đẩy vào Kafka, consumer xoá key. Mọi đường ghi (cả script tay, service khác) đều được bắt, không phụ thuộc app nhớ gọi xoá.

### Đã xoá sau commit mà vẫn thấy dữ liệu cũ kéo dài

Nghi ngờ theo thứ tự: reader đọc từ read replica bị lag rồi nạp lại cache giá trị cũ (rất hay gặp); có local cache (Caffeine) ở từng pod chưa được invalidate; xoá sai key (lệch format, thiếu prefix tenant); một luồng khác đang update cache bằng dữ liệu cũ; hoặc CDN/HTTP cache phía trước.

### Đóng race reader chậm

Reader đọc DB (v1), writer commit v2 và xoá key, reader set v1. Cách chặn:

- Version: lưu kèm `version`/`updated_at`, set bằng Lua chỉ khi version mới hơn bản đang có.
- Lease (kiểu Memcache của Facebook): khi miss, cache cấp một lease token; lệnh xoá làm lease mất hiệu lực, nên set bằng lease cũ bị từ chối.
- Delayed double delete: xoá lần hai sau khoảng thời gian lớn hơn thời gian đọc DB, đơn giản nhưng chỉ là xác suất.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi lại yêu cầu: dữ liệu cũ bao lâu là chấp nhận được? Giá sản phẩm 5 giây khác số dư tài khoản.
- Ý Senior: với dữ liệu yêu cầu đọc-sau-ghi, đọc thẳng từ primary cho chính người vừa ghi.
- Đo lường: so mẫu cache với DB định kỳ để biết tỉ lệ lệch thực tế.
- **Hiểu lầm thường gặp:** đặt xoá cache và ghi DB trong cùng `@Transactional` là atomic. Redis không tham gia transaction của DB.
