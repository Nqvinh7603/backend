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

Oracle coi **chuỗi rỗng là NULL**. Vậy `note = ''` chính là `note = NULL`: kết quả UNKNOWN, không dòng nào qua `WHERE`. Tìm bằng **`IS NULL`**.

| Viết | Oracle | PostgreSQL |
|---|---|---|
| Lưu `''` | Thành NULL | Vẫn là `''` |
| `note = ''` | Không ra dòng nào | Ra các dòng rỗng |
| `LENGTH('')` | NULL | 0 |

**3 ý phải nói:**

1. `''` là NULL.
2. Tìm bằng `IS NULL`.
3. Java đọc về `null`, không phải `""`.

## 1. Vì sao so sánh không ra gì?

Giống một ô để trắng trên tờ khai: Oracle không phân biệt "cố ý để trống" với "chưa điền".

```sql
INSERT INTO customer (id, note) VALUES (1, '');
SELECT * FROM customer WHERE note = '';       -- 0 dòng
SELECT * FROM customer WHERE note IS NULL;    -- có dòng 1
SELECT * FROM customer WHERE note <> 'VIP';   -- cũng thiếu dòng 1
```

So sánh với NULL ra UNKNOWN, mà `WHERE` chỉ giữ TRUE.

## 2. App Java gặp gì?

```java
customer.setNote("");                   // request 1 lưu xuống Oracle
String note = found.getNote();          // request 2 đọc lại: note == null
note.isBlank();                         // NullPointerException
```

- Cột `NOT NULL` từ chối `""` với lỗi `ORA-01400: cannot insert NULL`.
- Chặn ở cửa vào bằng `@NotBlank`, hoặc đổi `""` thành `null` trong code cho khớp với database.

## 3. Chuyển sang PostgreSQL thì sao?

Dữ liệu cũ chỉ có NULL. Nhưng từ ngày chuyển, app ghi `""` thì PostgreSQL giữ nguyên `''`, và câu lọc `note IS NULL` bắt đầu sót dòng.

Ghép chuỗi cũng khác: `'a' || NULL` ở Oracle ra `a`, ở PostgreSQL ra NULL.

## Câu hỏi nối tiếp

- **`IS NULL` có dùng được index không?** Index B-tree của Oracle không lưu dòng mà mọi cột trong index đều NULL. Thêm một cột không bao giờ NULL vào index, ví dụ `(note, id)`.
- **`NVL(note, '')` có cứu được không?** Không, nó vẫn trả về NULL. Dùng một giá trị khác rỗng, ví dụ `NVL(note, '-')`.
- **Bẫy:** "Đặt `UNIQUE` thì chỉ có một dòng rỗng." Oracle cho nhiều dòng NULL trong một cột `UNIQUE`.
