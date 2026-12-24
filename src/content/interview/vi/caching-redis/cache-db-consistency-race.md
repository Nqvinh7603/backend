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

Mục tiêu là cache **khớp lại DB trong thời gian ngắn**: xoá key qua **outbox hoặc CDC** có thử lại, luôn có **TTL** làm lưới an toàn.

```mermaid
flowchart TD
  W["Ghi DB + commit"] --> O["Outbox hoặc binlog"]
  O --> D["Worker hoặc Debezium"]
  D -->|"DEL key, có retry"| C["Redis"]
  C -->|"lỡ sót"| T["TTL hết hạn dọn"]
```

**3 ý phải nói:**

1. Xoá key qua outbox hoặc CDC.
2. Vẫn thấy bản cũ: nghi replica bị trễ.
3. Reader chậm: chặn bằng version.

## 1. Xoá cache thất bại thì sao?

Giống sửa giá trong kho nhưng quên thay bảng giá ở quầy: khách vẫn thấy giá cũ tới khi bảng hết hạn (TTL).

| Cách | Đánh giá |
|---|---|
| Thử lại ngay tại chỗ | không đủ, process có thể chết |
| **Outbox**: ghi sự kiện trong cùng transaction, worker xoá có retry | bền |
| **CDC**: Debezium đọc binlog, consumer xoá key | bắt được mọi đường ghi |

Redis **không tham gia** transaction của DB, nên `@Transactional` không lo được lệnh `DEL`.

## 2. Đã xoá mà vẫn thấy dữ liệu cũ?

Nghi theo thứ tự: read replica bị trễ rồi nạp lại bản cũ; local cache ở từng pod chưa xoá; xoá sai key; CDN phía trước.

## 3. Race "reader chậm" xảy ra thế nào?

Reader đọc DB (bản 1) → writer ghi bản 2 và xoá key → reader set bản 1 vào cache. Chặn bằng cách lưu kèm **version** và chỉ set khi version mới hơn (script Lua).

## Câu hỏi nối tiếp

- **Hỏi gì trước khi thiết kế?** Dữ liệu cũ bao lâu là chấp nhận được: giá sản phẩm 5 giây khác số dư tài khoản.
- **Người vừa ghi muốn thấy ngay?** Đọc thẳng DB chính cho người đó.
- **Bẫy:** "Xoá cache trong cùng `@Transactional` là atomic." Redis không thuộc transaction của DB.
