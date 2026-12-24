---
title: "Bind variable là gì? Vì sao nối chuỗi SQL làm Oracle ì hẳn khi đông người?"
level: mid
access: pro
order: 760
subtopic: oracle
tags: [oracle, performance, prepared-statement, sql-injection]
posts: [sql-chay-the-nao-va-execution-plan, connection-pool-hikaricp]
related: [query-fast-in-psql-slow-in-java, planner-row-estimate-statistics, slow-query-investigation-sql]
quiz:
  question: "Trang tra đơn nối thẳng mã đơn vào SQL: `WHERE id = 1001`, `WHERE id = 1002`… Lúc đông người, Oracle tốn CPU nhất vào việc gì?"
  options:
    - "Đọc cả bảng, vì viết số thẳng vào câu thì không dùng được index"
    - "Trả kết quả về app"
    - "Phân tích lại từng câu, vì câu nào cũng là câu mới"
    - "Khoá dòng, vì mỗi câu `SELECT` giữ một khoá"
  answer: 2
  why: "Khác một số là một câu SQL khác. Oracle phải phân tích và chọn plan lại từ đầu cho từng câu (hard parse), rồi giữ mỗi câu một chỗ trong shared pool."
  wrong:
    - "`id = 1001` vẫn dùng index như thường. Chậm ở bước phân tích câu, không phải bước đọc."
    - "Mỗi lần chỉ trả một đơn. Phần này nhỏ và viết kiểu nào cũng như nhau."
    - "Trong Oracle, `SELECT` thường không khoá dòng nào."
---

## Trả lời ngắn

**Bind variable** là chỗ trống trong câu SQL, giá trị gửi sau: `WHERE id = ?`. Câu không đổi nên Oracle **dùng lại plan** (soft parse). Nối chuỗi thì mỗi giá trị là một câu mới, phân tích từ đầu (**hard parse**).

| | Nối chuỗi | Bind variable |
|---|---|---|
| 10.000 mã đơn | 10.000 câu | 1 câu |
| Mỗi lần chạy | Hard parse | Soft parse |
| SQL injection | Có lỗ hổng | Không |

**3 ý phải nói:**

1. Khác một chữ là câu khác.
2. Hard parse tốn CPU.
3. Java: `PreparedStatement` với `?`.

## 1. Hard parse tốn ở đâu?

Oracle kiểm cú pháp, kiểm quyền, rồi chọn plan. Hàng nghìn lần mỗi giây thì CPU đầy, các session tranh nhau **shared pool** (vùng nhớ giữ câu SQL và plan).

```java
// Mỗi id là một câu SQL mới
jdbc.queryForObject("SELECT total FROM orders WHERE id = " + id, BigDecimal.class);

// Một câu cho mọi id
jdbc.queryForObject("SELECT total FROM orders WHERE id = ?", BigDecimal.class, id);
```

JPA và Spring Data dùng bind variable sẵn.

## 2. `IN` với danh sách dài ngắn khác nhau?

`IN (?, ?)` và `IN (?, ?, ?)` là hai câu khác nhau. Bật `hibernate.query.in_clause_parameter_padding`: Hibernate độn lên 2, 4, 8, 16… tham số, chỉ còn vài câu.

## 3. Khi nào bind variable làm chậm?

Khi dữ liệu lệch: 95% đơn là `DONE`, 1% là `PENDING`. Oracle chọn plan theo giá trị của lần đầu (bind peeking), nên plan hợp với `DONE` có thể dở với `PENDING`.

Thấy lệch nhiều thì Oracle tự giữ thêm plan. Cột ít giá trị thì viết thẳng `status = 'PENDING'` cũng ổn.

## Câu hỏi nối tiếp

- **Tìm câu bị nối chuỗi?** Gộp `v$sql` theo `force_matching_signature`: chung chữ ký là cùng một câu, khác giá trị.
- **`CURSOR_SHARING = FORCE` thì sao?** Chữa cháy: Oracle tự đổi giá trị thành bind, nhưng SQL injection vẫn còn.
- **`IN` quá 1.000 phần tử?** Trước 23ai báo ORA-01795. Chia lô, hoặc đổ vào bảng tạm rồi join.
- **Bẫy:** "Dùng `PreparedStatement` là an toàn." Nối chuỗi trước rồi mới `prepareStatement` thì không có gì được bind.
