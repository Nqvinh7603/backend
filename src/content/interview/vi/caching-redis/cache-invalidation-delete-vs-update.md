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

Xoá key, đừng cập nhật nó. Thứ tự là ghi DB, commit, rồi mới xoá. Xoá mấy lần, trước hay sau, kết quả vẫn như nhau.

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

## 1. Vì sao nên xoá key thay vì cập nhật

Admin A sửa giá từ 100 lên 120, ngay sau đó admin B sửa lên 130. Mỗi bên ghi DB xong thì `SET` giá mới vào Redis. Lệnh của A bị chậm trên mạng nên tới sau lệnh của B. DB đang là 130, cache lại là 120, và sai như vậy tới hết TTL.

Từng lệnh `SET` vẫn atomic, nhưng thứ tự tới thì không ai bảo đảm. Đổi cả hai sang `DEL` thì tới trước hay sau cũng chỉ là xoá, và lần đọc kế tiếp nạp 130 từ DB.

## 2. Xoá cache trước khi ghi DB sai ở đâu?

Writer xoá key, transaction còn đang chạy. Một reader vào, thấy cache trống nên đọc DB, và vì chưa commit nên nhận giá cũ rồi cất lại vào cache. Writer commit xong thì không còn ai xoá key đó nữa. Transaction càng lâu càng dễ dính.

## 3. Xoá cache sau commit với `@TransactionalEventListener`

Trong Spring, phát một event khi sửa sản phẩm và để listener chạy sau commit:

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void on(ProductChanged e) { redis.delete("product:" + e.id()); }
```

Vẫn còn một khe nhỏ: reader đọc giá cũ trước commit nhưng sau lệnh xoá mới cất vào cache. Xoá lần nữa sau vài trăm mili giây (delayed double delete) để dọn, còn sót thì TTL lo.

## Câu hỏi nối tiếp

- **Lệnh xoá thất bại thì sao?** Thử lại qua hàng đợi, hoặc dùng CDC đọc log của DB rồi xoá.
- **Khi nào cập nhật cache là hợp lý?** Khi mỗi key chỉ có một writer và có version để so sánh.
- **Bẫy:** Gọi xoá ở dòng cuối của method `@Transactional`. Lúc đó transaction chưa commit, reader vẫn kịp nạp lại giá cũ.
