---
title: "Địa chỉ 40 ký tự mà `VARCHAR2(50)` vẫn báo ORA-12899: vì sao, và sửa thế nào?"
level: mid
access: pro
order: 730
subtopic: oracle
tags: [oracle, data-types, encoding]
posts: [database, database-phan-2]
related: [oracle-empty-string-is-null, oracle-ddl-implicit-commit-migration, sql-ddl-dml-delete-truncate-drop]
quiz:
  question: "Database Oracle dùng UTF-8 (`AL32UTF8`), cấu hình mặc định. `VARCHAR2(50)` chứa được tối đa bao nhiêu?"
  options:
    - "50 ký tự, chữ nào cũng vậy"
    - "50 byte, nên ít hơn 50 ký tự khi có dấu tiếng Việt"
    - "200 byte, vì mỗi ký tự UTF-8 dài tối đa 4 byte"
    - "50 ký tự, còn dấu được lưu riêng"
  answer: 1
  why: "Mặc định Oracle đếm `VARCHAR2(n)` theo byte (`NLS_LENGTH_SEMANTICS = BYTE`). Chữ có dấu tiếng Việt chiếm 2 hoặc 3 byte, nên 50 byte chỉ vừa khoảng 35 đến 40 ký tự."
  wrong:
    - "Đúng khi khai báo `VARCHAR2(50 CHAR)`. Không ghi gì thì Oracle đếm byte."
    - "Một ký tự UTF-8 dài tối đa 4 byte, nhưng giới hạn của cột vẫn là 50 byte, không tự nhân lên."
    - "Dấu nằm luôn trong byte của chữ: `ễ` chiếm 3 byte, và cả 3 đều tính vào giới hạn 50."
---

## Trả lời ngắn

`VARCHAR2(50)` mặc định chứa 50 byte. Trong UTF-8, chữ có dấu tiếng Việt chiếm 2 hoặc 3 byte, nên 40 ký tự có thể vượt 50 byte. Khai báo `VARCHAR2(50 CHAR)` để đếm theo ký tự.

| Chuỗi | Ký tự | Byte |
|---|---|---|
| `a` | 1 | 1 |
| `đ`, `ư`, `ơ` | 1 | 2 |
| `ễ`, `ạ` | 1 | 3 |
| `Số 12 đường Nguyễn Thị Minh Khai, Quận 1` | 40 | 52 |

**3 ý phải nói:**

1. Mặc định đếm byte.
2. Khai báo `VARCHAR2(50 CHAR)`.
3. App và cột phải đếm cùng đơn vị.

## 1. Địa chỉ 40 ký tự chiếm 52 byte trong UTF-8

Địa chỉ ở dòng cuối bảng trên có hai chữ 2 byte (`đ`, `ư`) và năm chữ 3 byte (`ố`, `ờ`, `ễ`, `ị`, `ậ`). Cộng lại dư 12 byte so với số ký tự, thành 52, và Oracle từ chối lệnh ghi:

```text
ORA-12899: value too large for column "APP"."CUSTOMER"."ADDRESS" (actual: 52, maximum: 50)
```

Dữ liệu test thường là `test`, `abc`, mỗi chữ đúng 1 byte, nên không làm lộ lỗi. PostgreSQL và MySQL đếm `varchar(50)` theo ký tự, vì vậy schema chuyển từ đó sang Oracle dễ gặp lỗi này.

## 2. Đổi cột sang `VARCHAR2(50 CHAR)`

```sql
ALTER TABLE customer MODIFY (address VARCHAR2(50 CHAR));

-- Những cột còn đếm byte
SELECT table_name, column_name, char_length
FROM user_tab_columns
WHERE data_type = 'VARCHAR2' AND char_used = 'B';
```

Lệnh `ALTER` này chỉ nới rộng cột, dữ liệu cũ vẫn vừa. Câu thứ hai liệt kê các cột khác cần sửa cùng đợt.

## 3. `@Size(max = 50)` trong Java không đếm byte

`@Size` đếm theo `String.length()`. Nếu cột đếm byte, địa chỉ 40 ký tự qua được validation rồi mới bị database từ chối. Hibernate tự sinh bảng thì ghi sẵn `varchar2(50 char)`, còn script Flyway viết tay hay thiếu chữ `CHAR`, nên kiểm tra chỗ đó khi review.

## Câu hỏi nối tiếp

- **Đặt `NLS_LENGTH_SEMANTICS = CHAR` cho cả database được không?** Tài liệu Oracle khuyên không đặt ở mức instance. Ghi `CHAR` ngay trong từng cột.
- **`VARCHAR2(4000 CHAR)` chứa đủ 4.000 chữ có dấu?** Không. Trần vẫn là 4.000 byte, hoặc 32.767 byte khi `MAX_STRING_SIZE = EXTENDED`. Dài hơn thì dùng `CLOB`.
- **Bẫy:** Đổi sang `NVARCHAR2` là sửa nhầm chỗ. Database `AL32UTF8` đã lưu được tiếng Việt trong `VARCHAR2`, chỉ có đơn vị đếm là sai.
