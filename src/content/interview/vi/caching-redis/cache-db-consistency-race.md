---
status: hidden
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
  wrong:
    - "`@Transactional` chỉ quản transaction của DB. Lệnh `DEL` lỗi không được chạy lại, và ở đây DB đã commit xong."
    - "Không có TTL thì lần xoá bị mất để lại giá trị cũ mãi mãi, không còn gì dọn hộ."
    - "Xoá trước vẫn có thể lỗi, và reader chen giữa lúc xoá và lúc ghi DB sẽ nạp lại giá trị cũ vào cache."
---

## Trả lời ngắn

Chấp nhận cache lệch trong thời gian ngắn, nhưng phải chắc chắn nó khớp lại: xoá key qua outbox hoặc CDC có thử lại, luôn đặt TTL.

```mermaid
flowchart TD
  W["Ghi DB + commit"] --> O["Outbox hoặc binlog"]
  O --> D["Worker hoặc Debezium"]
  D -->|"DEL key, có retry"| C["Redis"]
  C -->|"lỡ sót"| T["TTL hết hạn dọn"]
```

**3 ý phải nói:**

1. Xoá key qua outbox hoặc CDC.
2. Vẫn thấy bản cũ: nghi replica trễ.
3. Reader chậm: chặn bằng version.

## 1. Xoá key qua outbox hoặc CDC

DB commit xong mà `DEL product:42` timeout thì Redis giữ giá cũ tới hết TTL. `@Transactional` không cứu được vì Redis không thuộc transaction của DB. Thử lại tại chỗ cũng chưa đủ, vì process có thể chết giữa chừng.

Với outbox, bạn ghi thêm dòng "product 42 đã đổi" trong cùng transaction. Worker đọc dòng đó và gọi `DEL`, lỗi thì thử lại. Với CDC, Debezium đọc log của DB (binlog ở MySQL, WAL ở PostgreSQL) rồi consumer xoá key.

Một app ghi thì outbox là đủ. Nhiều app ghi hoặc hay sửa thẳng bằng SQL thì dùng CDC, đổi lại phải vận hành thêm Debezium.

## 2. Bốn nguyên nhân cache vẫn giữ giá cũ

Kiểm tra theo thứ tự:

1. Read replica trễ, reader nạp lại bản cũ.
2. Local cache ở từng pod chưa được xoá.
3. Xoá sai tên key.
4. CDN còn giữ bản cũ.

## 3. Chặn reader ghi bản cũ bằng version

Reader đọc được bản 1 rồi khựng lại. Writer ghi bản 2 và xoá key. Sau đó reader mới `SET` bản 1, cache sai tới hết TTL.

Để chặn, writer xoá dữ liệu nhưng để lại version mới ở key riêng, TTL ngắn. Reader ghi qua script Lua, version cũ hơn thì bỏ qua.

## Câu hỏi nối tiếp

- **Trước khi thiết kế nên hỏi gì?** Dữ liệu cũ bao lâu thì chấp nhận được. Giá lệch 5 giây khác hẳn số dư tài khoản.
- **Người vừa sửa muốn thấy ngay?** Cho riêng người đó đọc thẳng DB chính.
- **Bẫy:** Đặt `DEL` trong `@Transactional` rồi coi như atomic. DB rollback thì key vẫn mất, `DEL` lỗi thì không ai chạy lại.
