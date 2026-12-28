---
title: "Vì sao trong Oracle, `WHERE note = ''` không bao giờ ra dòng nào?"
level: junior
access: pro
order: 710
subtopic: oracle
tags: [oracle, null, sql-basics]
posts: [database, database-phan-2]
related: [sql-null-pitfalls-not-in-avg, oracle-varchar2-byte-vs-char, oracle-rownum-order-by-paging]
quiz:
  question: "Trong Oracle, `INSERT INTO customer (id, note) VALUES (1, '')` chạy xong. Câu nào tìm ra dòng này?"
  options:
    - "`SELECT * FROM customer WHERE note = ''`"
    - "`SELECT * FROM customer WHERE note IS NULL`"
    - "`SELECT * FROM customer WHERE LENGTH(note) = 0`"
    - "`SELECT * FROM customer WHERE NVL(note, '') = ''`"
  answer: 1
  why: "Oracle lưu chuỗi rỗng thành NULL, nên chỉ `IS NULL` tìm ra. Ba câu kia đều so sánh với NULL: kết quả là UNKNOWN và `WHERE` bỏ dòng đó."
  wrong:
    - "`''` cũng là NULL. `note = NULL` ra UNKNOWN, nên không dòng nào qua được `WHERE`."
    - "`LENGTH(NULL)` là NULL, không phải 0. Điều kiện ra UNKNOWN."
    - "`NVL(note, '')` đổi NULL thành `''`, mà `''` lại là NULL, nên vẫn là so với NULL."
---

## Trả lời ngắn

Oracle lưu chuỗi rỗng thành NULL. Vì vậy `note = ''` chính là `note = NULL`: kết quả UNKNOWN, không dòng nào qua `WHERE`. Tìm bằng `IS NULL`.

| Viết | Oracle | PostgreSQL |
|---|---|---|
| Lưu `''` | Thành NULL | Vẫn là `''` |
| `note = ''` | Không ra dòng nào | Ra các dòng rỗng |
| `LENGTH('')` | NULL | 0 |

**3 ý phải nói:**

1. `''` là NULL.
2. Tìm bằng `IS NULL`.
3. Java đọc về `null`, không phải `""`.

## 1. Oracle lưu `''` thành NULL nên phép `=` không khớp

Câu `INSERT` dưới đây báo thành công, nhưng câu `SELECT` ngay sau nó trả về 0 dòng.

```sql
INSERT INTO customer (id, note) VALUES (1, '');
SELECT * FROM customer WHERE note = '';       -- 0 dòng
SELECT * FROM customer WHERE note IS NULL;    -- có dòng 1
SELECT * FROM customer WHERE note <> 'VIP';   -- cũng thiếu dòng 1
```

Giá trị đã thành NULL từ lúc lưu, và `''` viết trong `WHERE` cũng là NULL. Phép so sánh với NULL luôn ra UNKNOWN, mà `WHERE` chỉ giữ dòng ra TRUE. Câu cuối bỏ sót khách số 1 cũng vì vậy; muốn lấy đủ thì thêm `OR note IS NULL`.

## 2. Java ghi `""` nhưng đọc về `null`

```java
customer.setNote("");                   // request 1 lưu xuống Oracle
String note = found.getNote();          // request 2 đọc lại: note == null
note.isBlank();                         // NullPointerException
```

Code chưa từng gán `null` mà request thứ hai vẫn ném `NullPointerException`. Nếu cột là `NOT NULL` thì lỗi tới sớm hơn, ngay lúc lưu: `ORA-01400: cannot insert NULL`.

Trường bắt buộc thì kiểm bằng `@NotBlank` khi nhận request. Trường tuỳ chọn thì đổi `""` thành `null` trước khi lưu, để Java và database giữ cùng một giá trị.

## 3. PostgreSQL phân biệt `''` với NULL

Dữ liệu chuyển từ Oracle sang chỉ có NULL. Từ ngày chuyển, app ghi `""` thì PostgreSQL giữ nguyên `''`, và câu lọc `note IS NULL` bắt đầu sót những dòng mới đó.

Ghép chuỗi cũng khác: `'a' || NULL` ở Oracle ra `a`, ở PostgreSQL ra NULL.

## Câu hỏi nối tiếp

- **`IS NULL` có dùng được index không?** Index B-tree của Oracle không lưu dòng mà mọi cột trong index đều NULL. Thêm một cột không bao giờ NULL vào index, ví dụ `(note, id)`.
- **`NVL(note, '')` có giúp được không?** Không, nó vẫn trả về NULL. Dùng một giá trị khác rỗng, ví dụ `NVL(note, '-')`.
- **Bẫy:** `UNIQUE` không giới hạn được số dòng rỗng. Trong Oracle chúng đều là NULL, và một cột `UNIQUE` nhận nhiều dòng NULL.
