---
title: "Chọn kiểu dữ liệu cột thế nào: tiền, INT(11), VARCHAR hay TEXT?"
level: junior
access: free
order: 120
subtopic: schema-basics
tags: [data-types, schema]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, timestamp-vs-datetime-timestamptz]
quiz:
  question: "Cột giá tiền khai báo `DOUBLE`, Java dùng `double`. Vấn đề là gì?"
  options:
    - "Không sao nếu làm tròn 2 chữ số khi hiển thị"
    - "Số thực nhị phân không biểu diễn chính xác 0.1, cộng dồn sẽ lệch tiền"
    - "Chỉ chậm hơn `DECIMAL`, kết quả tính vẫn chính xác"
    - "`DOUBLE` không lưu được số âm nên không hoàn tiền được"
  answer: 1
  why: "`DOUBLE` là số thực nhị phân, nhiều số thập phân như 0.1 chỉ là xấp xỉ, sai số tích luỹ qua phép tính. Làm tròn khi hiển thị không sửa được tổng đã sai; dùng `DECIMAL` + `BigDecimal`."
---

## Trả lời ngắn

**Tiền** dùng `DECIMAL(p, s)` + `BigDecimal` (hoặc **số nguyên đơn vị nhỏ nhất**), **không bao giờ `FLOAT`/`DOUBLE`**. **`INT(1)` và `INT(11)` giống hệt nhau**; ở PostgreSQL **`varchar(n)` và `text` lưu như nhau**.

```mermaid
flowchart TD
  C{"Cột lưu gì?"} -->|"tiền"| M["DECIMAL + BigDecimal<br/>hoặc BIGINT đơn vị nhỏ"]
  C -->|"khoá chính"| K["BIGINT từ đầu"]
  C -->|"số nguyên"| I["INT: n trong INT(n)<br/>chỉ là độ rộng hiển thị"]
  C -->|"chuỗi, PostgreSQL"| S["text hoặc varchar(n)<br/>như nhau"]
```

**3 ý phải nói:**

1. Tiền: **`DECIMAL` + `BigDecimal`** hoặc `BIGINT` đơn vị nhỏ nhất; tạo `BigDecimal` **từ chuỗi hoặc `valueOf`**, không từ `double`.
2. **`INT(n)`**: n chỉ là độ rộng hiển thị, đều 4 byte; PK dùng **`BIGINT` từ đầu**.
3. PostgreSQL: **`varchar(n)` không nhanh hơn `text`**; MySQL `TEXT` có hạn chế thật.

## 1. Vì sao không dùng số thực cho tiền?

`FLOAT`/`DOUBLE` (IEEE 754) lưu **giá trị nhị phân gần nhất**, nên 0,1 không chính xác:

```java
double s = 0; for (int i = 0; i < 10; i++) s += 0.10;   // 0.9999999999999999
new BigDecimal(0.1);       // 0.1000000000000000055511151231257827...
BigDecimal.valueOf(0.1);   // 0.1
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

Sai số nhỏ, nhưng cộng dồn qua hàng triệu giao dịch thì **đối soát lệch**.

- DB: `DECIMAL(19, 4)` hoặc theo yêu cầu nghiệp vụ.
- Hệ thanh toán: `BIGINT` theo đơn vị nhỏ nhất (xu, đồng) kèm cột **mã tiền tệ**.

## 2. Số trong `INT(11)` nghĩa là gì?

**Chỉ là độ rộng hiển thị**, không đổi miền giá trị. MySQL 8 đã deprecate nó; `INT(11)` hiện thành `INT`.

| Kiểu | Kích thước | Miền |
|---|---|---|
| `TINYINT` | 1 byte | -128..127 |
| `INT` | 4 byte | ±2,1 tỷ |
| `BIGINT` | 8 byte | ±9,2 × 10¹⁸ |

Khoá chính bảng có thể lớn: dùng **`BIGINT` ngay từ đầu**; đổi kiểu cột khoá trên bảng hàng trăm triệu dòng rất đắt.

## 3. `varchar` và `text` khác nhau thế nào?

| Tiêu chí | PostgreSQL | MySQL (InnoDB) |
|---|---|---|
| `varchar(n)` | = `text` + ràng buộc độ dài | Lưu inline, index được toàn bộ (tới giới hạn 3072 byte) |
| `text` | Nén và đẩy ra TOAST tự động | Có thể nằm ngoài trang, chỉ index prefix, sort dùng bảng tạm trên đĩa |

Ở PostgreSQL có thể dùng `text` + `CHECK` để **đổi giới hạn độ dài mà không viết lại bảng**.

## Câu hỏi nối tiếp

- **Làm tròn tiền theo quy tắc nào?** `RoundingMode.HALF_EVEN` (banker's rounding), làm tròn ở bước cuối, không ở từng bước.
- **Chọn kiểu cột có gì cần nghĩ xa?** Kiểu cột là hợp đồng dài hạn; đổi sau này cần migration online, nên chọn rộng vừa đủ ngay từ đầu.
- **Bẫy:** "`INT(11)` chứa được số 11 chữ số" hay "`varchar(255)` nhanh hơn `text` ở PostgreSQL." Cả hai đều sai.
