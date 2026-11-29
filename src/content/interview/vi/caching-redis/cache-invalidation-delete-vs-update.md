---
title: "Khi dữ liệu thay đổi, nên update hay xoá key cache, và ghi DB trước hay xoá cache trước?"
level: mid
access: free
order: 210
subtopic: cache-failures
tags: [invalidation, consistency]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-db-consistency-race, cache-write-strategies]
---

## Trả lời ngắn

Mặc định **xoá key thay vì update**, theo thứ tự: **ghi DB, commit, rồi mới xoá cache**. Xoá an toàn hơn vì hai writer cùng update cache có thể **ghi đè sai thứ tự**, còn xoá thì lần đọc sau luôn nạp bản mới nhất. **Xoá cache trước khi ghi DB** mở ra cửa sổ để reader nạp lại giá trị cũ.

## 1. Vì sao không update cache?

| Bước | DB | Cache |
|---|---|---|
| A ghi DB = 1 | 1 | |
| B ghi DB = 2 | 2 | |
| B set cache = 2 | 2 | 2 |
| A set cache = 1 (đến muộn) | 2 | **1 (sai tới hết TTL)** |

Update cache còn đòi **tính lại cả object** (có khi là kết quả join nhiều bảng) ở mọi chỗ ghi. **Xoá thì idempotent**, thứ tự không quan trọng.

## 2. Vì sao ghi DB trước rồi mới xoá?

Nếu xoá trước:

1. Writer xoá key.
2. Reader miss, đọc DB **vẫn là giá trị cũ** (writer chưa commit).
3. Reader set cache giá trị cũ.
4. Writer commit. Cache sai tới hết TTL.

Cửa sổ này **rộng bằng cả transaction**, rất dễ xảy ra. Ghi DB rồi xoá vẫn còn một race hiếm, nhưng cửa sổ hẹp hơn nhiều.

## 3. Xoá "sau commit" trong Spring thế nào?

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void on(ProductChanged e) { redis.delete("product:" + e.id()); }
```

**Không xoá bên trong method `@Transactional`**: lúc đó chưa commit.

## 4. "Delayed double delete" là gì?

Xoá ngay sau commit, rồi **xoá lần nữa sau vài trăm ms** để dọn giá trị cũ mà reader chậm vừa nạp.

## Tóm tắt

- Xoá key, không update.
- Ghi DB → commit → xoá cache.
- Dùng `AFTER_COMMIT`, không xoá trong `@Transactional`.
- Delayed double delete dọn race hiếm.
- TTL luôn là lưới an toàn cuối.

## Câu hỏi nối tiếp

- **Xoá cache thất bại thì sao?** Retry qua hàng đợi, hoặc dùng CDC đọc binlog để xoá.
- **Khi nào update cache là hợp lý?** Khi mỗi key chỉ có **một writer** và có version để so sánh.
- **Bẫy:** "Xoá cache bên trong `@Transactional` là sau khi ghi." Transaction chưa commit, reader vẫn đọc được giá trị cũ.
