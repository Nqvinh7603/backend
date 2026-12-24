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
  wrong:
    - "Làm tròn lúc hiển thị không sửa được tổng đã cộng lệch; sai số nằm sẵn trong giá trị lưu và tính."
    - "Vấn đề là sai số chứ không phải tốc độ: `0.1 + 0.2` bằng `double` không ra đúng `0.3`."
    - "`DOUBLE` lưu số âm bình thường; cái nó không làm được là biểu diễn chính xác số thập phân."
---

## Trả lời ngắn

**Tiền** dùng `DECIMAL` + `BigDecimal` (hoặc **số nguyên theo đơn vị nhỏ nhất**), **không bao giờ `FLOAT`/`DOUBLE`**. **`INT(1)` và `INT(11)` giống hệt nhau**; ở PostgreSQL `varchar(n)` và `text` lưu như nhau.

```mermaid
flowchart TD
  C{"Cột lưu gì?"} -->|"tiền"| M["DECIMAL + BigDecimal<br/>hoặc BIGINT đơn vị nhỏ"]
  C -->|"khoá chính"| K["BIGINT từ đầu"]
  C -->|"số nguyên"| I["INT: n trong INT(n)<br/>chỉ là độ rộng hiển thị"]
  C -->|"chuỗi, PostgreSQL"| S["text hoặc varchar(n)<br/>như nhau"]
```

**3 ý phải nói:**

1. Tiền không dùng số thực.
2. `INT(n)`: n chỉ để hiển thị.
3. Primary key dùng `BIGINT` từ đầu.

## 1. Vì sao không dùng số thực cho tiền?

Giống viết 1/3 thành 0,333: viết bao nhiêu chữ số cũng thiếu một chút. Máy tính lưu số thực ở hệ nhị phân nên 0,1 cũng là số "viết mãi không hết".

```java
double s = 0; for (int i = 0; i < 10; i++) s += 0.10;   // 0.9999999999999999
BigDecimal.valueOf(0.1);   // 0.1 (đừng dùng new BigDecimal(0.1))
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

Sai số nhỏ, nhưng cộng qua hàng triệu giao dịch thì **đối soát lệch**; làm tròn khi hiển thị không sửa được tổng đã sai. DB dùng `DECIMAL(19, 4)`, hoặc `BIGINT` theo đồng/xu kèm cột mã tiền tệ.

## 2. Số trong `INT(11)` nghĩa là gì?

**Chỉ là độ rộng hiển thị**, không đổi miền giá trị: `INT` luôn 4 byte, tối đa khoảng 2,1 tỷ. MySQL 8.0.17 đã deprecate nó. Primary key bảng có thể lớn thì dùng **`BIGINT` ngay từ đầu**; đổi kiểu key trên bảng trăm triệu dòng rất đắt.

## 3. `varchar` hay `text`?

- **PostgreSQL**: `varchar(n)` chỉ là `text` thêm giới hạn độ dài, không nhanh hơn.
- **MySQL**: `TEXT` có hạn chế thật: chỉ index được phần đầu, không đặt được `DEFAULT` là hằng số; chuỗi ngắn dùng `VARCHAR`.

## Câu hỏi nối tiếp

- **Làm tròn tiền theo quy tắc nào?** `RoundingMode.HALF_EVEN`, làm tròn ở bước cuối, không ở từng bước.
- **Vì sao chọn kiểu cột cẩn thận?** Đổi sau này cần migration online, nên chọn rộng vừa đủ ngay từ đầu.
- **Bẫy:** "`INT(11)` chứa được số 11 chữ số" hay "`varchar(255)` nhanh hơn `text` ở PostgreSQL." Cả hai đều sai.
