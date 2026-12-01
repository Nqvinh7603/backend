---
title: "Khi dữ liệu thay đổi, nên update hay xoá key cache, và ghi DB trước hay xoá cache trước?"
level: mid
access: free
order: 310
subtopic: cache-failures
tags: [invalidation, consistency]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-db-consistency-race, cache-write-strategies]
quiz:
  question: "Hai request cập nhật giá 100 → 120 rồi 120 → 130, mỗi request `SET` giá mới vào cache sau khi ghi DB. Rủi ro chính là gì?"
  options:
    - "Không có rủi ro, vì Redis đơn luồng nên `SET` là atomic"
    - "Hai lệnh `SET` có thể đến sai thứ tự, cache giữ 120 tới hết TTL"
    - "Redis từ chối `SET` thứ hai vì key đã tồn tại"
    - "DB bị khoá lâu hơn vì phải chờ cache ghi xong"
  answer: 1
  why: "Mỗi `SET` atomic, nhưng thứ tự giữa hai writer thì không được bảo đảm, nên cache có thể lệch DB. Xoá key là idempotent: thứ tự nào cũng ra kết quả đúng, lần đọc sau nạp bản mới."
---

## Trả lời ngắn

Mặc định **xoá key thay vì update**, theo thứ tự **ghi DB, commit, rồi mới xoá cache**. Xoá **idempotent** nên không sợ ghi đè sai thứ tự; xoá cache trước khi ghi DB thì reader dễ nạp lại giá trị cũ.

```mermaid
flowchart TD
  A["Ghi DB"] --> B["Commit"]
  B -->|"AFTER_COMMIT"| C["DEL key"]
  C -->|"vài trăm ms sau"| D["DEL lần nữa"]
  D --> E["Lần đọc sau nạp bản mới"]
```

**3 ý phải nói:**

1. **Xoá, không update**: hai writer cùng update cache có thể **đến sai thứ tự**, cache giữ giá trị cũ tới hết TTL.
2. **Ghi DB → commit → xoá**; trong Spring dùng `@TransactionalEventListener(AFTER_COMMIT)`, không xoá trong method `@Transactional`.
3. **Delayed double delete** dọn race hiếm của reader chậm; **TTL** luôn là lưới an toàn cuối.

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

## Câu hỏi nối tiếp

- **Xoá cache thất bại thì sao?** Retry qua hàng đợi, hoặc dùng CDC đọc binlog để xoá.
- **Khi nào update cache là hợp lý?** Khi mỗi key chỉ có **một writer** và có version để so sánh.
- **Bẫy:** "Xoá cache bên trong `@Transactional` là sau khi ghi." Transaction chưa commit, reader vẫn đọc được giá trị cũ.
