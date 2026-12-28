---
title: "Cache cấp 1 và cấp 2 trong MyBatis khác nhau thế nào? Khi nào cache làm sai dữ liệu?"
level: senior
access: pro_only
order: 700
subtopic: mybatis
tags: [mybatis, cache, first-level-cache, second-level-cache]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [jpa-persistence-context-first-level-cache, mybatis-spring-transaction-sqlsessiontemplate]
quiz:
  question: "App chạy 3 instance, `ProductMapper.xml` có `<cache/>`. Instance 1 cập nhật giá. Instance 2 đọc giá thế nào?"
  options:
    - "Giá mới, vì `update` xoá cache trên mọi instance"
    - "Lỗi, vì cache cấp 2 không chạy được khi có nhiều instance"
    - "Giá mới, vì cache cấp 2 chỉ sống trong một transaction"
    - "Có thể giá cũ, vì mỗi instance giữ cache riêng trong bộ nhớ"
  answer: 3
  why: "Cache cấp 2 mặc định nằm trong heap của từng instance. `update` chỉ xoá cache ở instance chạy nó; instance khác vẫn trả giá cũ, vì `<cache/>` mặc định không có hạn (`flushInterval`)."
  wrong:
    - "`update` chỉ xoá cache của namespace ở instance chạy nó; các instance khác không được báo gì."
    - "Nhiều instance vẫn chạy được, không có lỗi nào; chỉ là mỗi bên giữ một cache riêng và có thể lệch nhau."
    - "Sống trong một transaction là cache cấp 1. Cache cấp 2 sống theo namespace, qua nhiều session và transaction."
---

## Trả lời ngắn

Cache cấp 1 sống trong một `SqlSession` (với Spring là một transaction) và luôn bật. Cache cấp 2 dùng chung theo namespace, bật bằng `<cache/>`, dễ trả dữ liệu cũ.

| | Cấp 1 | Cấp 2 |
| --- | --- | --- |
| Phạm vi | một `SqlSession` | một namespace, cả app |
| Mặc định | bật | tắt |
| Bị xoá khi | insert/update/delete, commit | insert/update/delete cùng namespace |

**3 ý phải nói:**

1. Cấp 1 chỉ có tác dụng trong transaction.
2. Cấp 2 nằm trong heap từng instance.
3. Nhiều instance thì tắt cấp 2.

## 1. Gọi `findById(7)` hai lần, DB chỉ nhận một câu

Lần gọi thứ hai trong cùng transaction lấy luôn kết quả cũ từ cache cấp 1. Nó sai khi giữa hai lần có ai sửa dòng đó mà MyBatis không biết:

```java
@Transactional
void check() {
  mapper.findById(7);   // SQL chạy: stock = 5
  jdbc.update("UPDATE product SET stock = 0 WHERE id = 7");
  mapper.findById(7);   // không chạy SQL: vẫn stock = 5
}
```

`JdbcTemplate` ghi thẳng xuống DB nên cache không bị xoá. Cần số mới thì đặt `flushCache="true"` trên câu `select` đó, hoặc đặt `localCacheScope: STATEMENT` cho cả app.

## 2. Instance 1 sửa giá, instance 2 vẫn bán giá cũ

Cache cấp 2 mặc định nằm trong heap của từng JVM. Câu `update` ở instance 1 chỉ xoá cache tại đó. Instance 2 không được báo gì, và `<cache/>` mặc định không có hạn, nên giá cũ nằm lại rất lâu.

Một instance vẫn có thể sai. `OrderMapper` cập nhật bảng `product` thì cache của `ProductMapper` còn nguyên, vì hai mapper khác namespace. DBA sửa tay hay job khác ghi thẳng DB cũng vậy.

## 3. Bảng tỉnh thành thì bật được

Cấp 2 hợp với bảng tra cứu gần như không đổi, như tỉnh thành hay mã ngân hàng, trong app chạy một instance. Còn lại dùng Redis với `@Cacheable`: các instance đọc chung, có TTL, ghi xong xoá key.

## Câu hỏi nối tiếp

- **Cấp 2 nhận dữ liệu lúc nào?** Khi session commit hoặc đóng.
- **So với Hibernate?** Cấp 1 giống persistence context, nhưng MyBatis không có dirty checking.
- **Bẫy:** Thêm `<cache/>` lúc app còn một instance rồi quên. Scale lên ba thì người dùng tải lại trang thấy giá nhảy qua nhảy lại.
