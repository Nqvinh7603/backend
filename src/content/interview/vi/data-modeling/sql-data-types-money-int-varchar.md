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

Tiền dùng `DECIMAL` với `BigDecimal`, hoặc số nguyên theo đơn vị nhỏ nhất; đừng dùng `FLOAT`/`DOUBLE`. `INT(1)` và `INT(11)` chứa được như nhau. Ở PostgreSQL, `varchar(n)` và `text` lưu như nhau.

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

## 1. Lưu tiền bằng `DECIMAL`, không dùng `DOUBLE`

Dòng đầu của đoạn này chạy ra 0.9999999999999999:

```java
double s = 0; for (int i = 0; i < 10; i++) s += 0.10;   // 0.9999999999999999
BigDecimal.valueOf(0.1);   // 0.1 (đừng dùng new BigDecimal(0.1))
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

`double` lưu số ở hệ nhị phân, mà 0,1 viết ở hệ đó thì dài vô hạn nên bị cắt bớt. Mỗi phép cộng lệch một chút, cộng qua hàng triệu giao dịch thì đối soát không khớp. Làm tròn lúc hiển thị chỉ che đi, tổng trong DB vẫn sai.

Trong DB khai `DECIMAL(19, 4)`. Cách khác là `BIGINT` đếm theo đồng hoặc xu, kèm một cột mã tiền tệ.

## 2. Ý nghĩa số 11 trong `INT(11)`

Đó là độ rộng hiển thị, MySQL đã deprecate từ 8.0.17. `INT` luôn chiếm 4 byte và chứa tối đa khoảng 2,1 tỷ. Bảng có thể lớn thì đặt primary key là `BIGINT` ngay hôm tạo bảng, vì đổi kiểu key khi đã có trăm triệu dòng rất đắt.

## 3. `VARCHAR` và `TEXT` trên PostgreSQL và MySQL

Trên PostgreSQL, `varchar(n)` là `text` thêm giới hạn độ dài, tốc độ như nhau. Cần chặn độ dài thì dùng `varchar(n)`, không thì `text`.

MySQL thì khác: cột `TEXT` chỉ index được phần đầu và không nhận `DEFAULT` là hằng số. Chuỗi ngắn ở MySQL cứ dùng `VARCHAR`.

## Câu hỏi nối tiếp

- **Làm tròn tiền theo quy tắc nào?** Thường là `RoundingMode.HALF_EVEN`, làm một lần ở bước cuối.
- **Sao phải chọn kiểu cột kỹ từ đầu?** Đổi về sau cần migration online trên bảng đang chạy.
- **Bẫy:** Tưởng `INT(11)` chứa được số 11 chữ số. Id chạm khoảng 2,1 tỷ là insert báo lỗi, dù trong ngoặc ghi số mấy.
