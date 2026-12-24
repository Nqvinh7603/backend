---
title: "Khi dữ liệu thay đổi, nên update hay xoá key cache, và ghi DB trước hay xoá cache trước?"
level: mid
access: pro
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
  wrong:
    - "Đúng là mỗi `SET` atomic, nhưng điều đó không xếp thứ tự giữa hai request. `SET` 120 vẫn có thể tới sau `SET` 130."
    - "`SET` thường ghi đè giá trị cũ. Redis chỉ từ chối khi lệnh có thêm `NX`."
    - "Một lệnh `SET` vào Redis chỉ tốn cỡ mili giây. Cái đáng lo là cache lệch DB, không phải thời gian giữ lock."
---

## Trả lời ngắn

Mặc định **xoá key thay vì cập nhật**, theo thứ tự **ghi DB, commit, rồi mới xoá cache**. Xoá làm lại bao nhiêu lần cũng như nhau, nên không sợ sai thứ tự.

```mermaid
flowchart TD
  A["Ghi DB"] --> B["Commit"]
  B -->|"AFTER_COMMIT"| C["DEL key"]
  C --> E["Lần đọc sau nạp bản mới"]
```

**3 ý phải nói:**

1. Xoá key, không cập nhật cache.
2. Ghi DB, commit rồi mới xoá.
3. TTL là lưới an toàn cuối cùng.

## 1. Vì sao không cập nhật cache?

Giống hai người cùng sửa bảng giá: người sửa sau mà dán bảng trước thì bảng cũ lại đè lên.

| Bước | DB | Cache |
|---|---|---|
| A ghi DB = 1 | 1 | |
| B ghi DB = 2, set cache = 2 | 2 | 2 |
| A set cache = 1 (đến muộn) | 2 | **1, sai tới hết TTL** |

Xoá thì thứ tự nào cũng ra kết quả đúng: lần đọc sau nạp bản mới.

## 2. Vì sao ghi DB trước rồi mới xoá?

Xoá trước thì trong lúc writer chưa commit, reader miss, đọc DB **vẫn là giá trị cũ** rồi nạp lại vào cache. Cửa sổ lỗi này rộng bằng cả transaction.

## 3. Xoá "sau commit" trong Spring thế nào?

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void on(ProductChanged e) { redis.delete("product:" + e.id()); }
```

Có thể xoá thêm lần nữa sau vài trăm ms (delayed double delete) để dọn bản cũ do reader chậm nạp.

## Câu hỏi nối tiếp

- **Xoá cache thất bại thì sao?** Thử lại qua hàng đợi, hoặc dùng CDC đọc binlog để xoá.
- **Khi nào cập nhật cache là hợp lý?** Khi mỗi key chỉ có một writer và có version để so sánh.
- **Bẫy:** "Xoá cache bên trong `@Transactional` là sau khi ghi." Lúc đó chưa commit, reader vẫn đọc được giá trị cũ.
