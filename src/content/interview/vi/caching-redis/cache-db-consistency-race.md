---
title: "Làm sao giữ cache nhất quán với DB khi xoá cache thất bại hoặc có race giữa reader và writer?"
level: senior
access: pro
order: 340
subtopic: cache-failures
tags: [consistency, invalidation, cdc]
posts: [cache-aside-va-invalidation]
related: [cache-invalidation-delete-vs-update, cache-aside-pattern, multi-level-cache-local-redis]
quiz:
  question: "Service ghi DB, commit, rồi gọi `DEL` key nhưng Redis timeout và lần xoá bị mất. Cách nào bảo đảm key cuối cùng vẫn được xoá?"
  options:
    - "Bọc ghi DB và `DEL` trong cùng một `@Transactional` để rollback cùng"
    - "Bỏ TTL để key chỉ đổi khi có lệnh xoá rõ ràng"
    - "Đổi sang xoá cache trước rồi mới ghi DB"
    - "Đưa việc xoá qua outbox hoặc CDC có retry, giữ TTL làm lưới an toàn"
  answer: 3
  why: "Redis không tham gia transaction của DB, nên `@Transactional` không rollback hay retry được `DEL`. Outbox/CDC tách invalidation khỏi request và retry tới khi xong; TTL dọn nốt nếu vẫn sót."
---

## Trả lời ngắn

Không có **nhất quán mạnh** giữa cache và DB mà không trả giá lớn, nên mục tiêu là **nhất quán cuối cùng có giới hạn thời gian**: xoá key qua **outbox hoặc CDC** có retry, luôn có **TTL** làm lưới an toàn.

```mermaid
flowchart TD
  W["Ghi DB + commit"] --> O["Outbox hoặc binlog"]
  O --> D["Worker hoặc Debezium"]
  D -->|"DEL key, có retry"| C["Redis"]
  C -->|"lỡ sót"| T["TTL hết hạn dọn"]
```

**3 ý phải nói:**

1. Đưa invalidation ra khỏi luồng request: **outbox** hoặc **CDC** (Debezium đọc binlog) xoá key **có retry**; **TTL** luôn là lưới an toàn.
2. Xoá rồi vẫn thấy dữ liệu cũ: nghi trước tiên **read replica bị lag**, rồi tới local cache, xoá sai key.
3. Race **reader chậm** set lại giá trị cũ sau khi writer xoá: chặn bằng **version** hoặc **lease**.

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

## Câu hỏi nối tiếp

- **Hỏi lại gì trước khi thiết kế?** Dữ liệu cũ bao lâu là chấp nhận được: giá sản phẩm 5 giây khác số dư tài khoản.
- **Đọc-sau-ghi cho chính người vừa ghi?** Đọc thẳng primary cho người đó; định kỳ so mẫu cache với DB để biết tỉ lệ lệch thật.
- **Bẫy:** "Xoá cache và ghi DB trong cùng `@Transactional` là atomic." Redis không tham gia transaction của DB.

::::deep[Quy trình cập nhật đầy đủ, từng bước]
**Đường ghi** (cache-aside):

1. Ghi DB trong transaction, **cùng transaction** ghi một dòng outbox `ProductChanged(id, version)`; hoặc để CDC đọc binlog/WAL.
2. **Sau commit**, xoá key ngay một lần (nhanh, giảm cửa sổ cũ). Spring: `@TransactionalEventListener(phase = AFTER_COMMIT)`.
3. Worker outbox/CDC xoá lại key **có retry**: lưới an toàn khi bước 2 lỗi hoặc pod chết.
4. Muốn chặn hẳn "reader chậm": thay vì `DEL`, ghi một **tombstone** mang `version` mới, TTL ngắn.

**Đường đọc**: miss thì đọc **primary** (không đọc replica đang lag), rồi set **có điều kiện version** bằng Lua:

```lua
-- KEYS[1]=key  ARGV[1]=version  ARGV[2]=value  ARGV[3]=ttl giây
local cur = redis.call('HGET', KEYS[1], 'v')
if cur and tonumber(cur) >= tonumber(ARGV[1]) then return 0 end  -- đã có bản mới hơn hoặc tombstone
redis.call('HSET', KEYS[1], 'v', ARGV[1], 'd', ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return 1
```

Reader đọc phải tombstone (có `v` mà không có `d`) thì coi là miss. Reader chậm mang version cũ gặp tombstone version mới sẽ bị từ chối, nên không còn cửa sổ ghi đè bản cũ. Đổi lại phức tạp hơn hẳn; chỉ làm cho dữ liệu mà cũ vài giây là có hại thật (giá, quyền), còn lại TTL + xoá sau commit + CDC là đủ.
::::
