---
title: "Chọn kiểu dữ liệu cột thế nào: tiền, INT(11), VARCHAR hay TEXT?"
level: junior
access: free
order: 1000
tags: [data-types, schema]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, timestamp-vs-datetime-timestamptz]
---

## Trả lời ngắn

Tiền dùng `DECIMAL(p, s)` trong DB và `BigDecimal` trong Java (hoặc số nguyên theo đơn vị nhỏ nhất), không bao giờ `FLOAT`/`DOUBLE`. `INT(1)` và `INT(11)` giống hệt nhau, đều 4 byte; số trong ngoặc chỉ là độ rộng hiển thị. Ở PostgreSQL, `varchar(n)` và `text` lưu như nhau, `n` chỉ là ràng buộc độ dài; ở MySQL `TEXT` thì có hạn chế thật.

## Giải thích sâu

### Tiền và số thực

`FLOAT`/`DOUBLE` theo IEEE 754 lưu giá trị nhị phân gần nhất, nên 0,1 không biểu diễn chính xác: cộng mười lần `0.10` bằng `double` ra `0.9999999999999999`. Sai số nhỏ nhưng cộng dồn qua hàng triệu giao dịch thì đối soát lệch. Dùng `DECIMAL(19, 4)` (hoặc theo yêu cầu nghiệp vụ), và trong Java tạo `BigDecimal` từ chuỗi hoặc `BigDecimal.valueOf`, không dùng `new BigDecimal(0.1)`. Cách thay thế phổ biến ở hệ thanh toán: lưu `BIGINT` theo đơn vị nhỏ nhất (xu, đồng) kèm cột mã tiền tệ.

```java
new BigDecimal(0.1);          // 0.1000000000000000055511151231257827...
BigDecimal.valueOf(0.1);      // 0.1
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

### Số nguyên

Miền giá trị do kiểu quyết định: `TINYINT` 1 byte, `INT` 4 byte (±2,1 tỷ), `BIGINT` 8 byte. MySQL 8 đã deprecate display width, `INT(11)` hiện ra thành `INT`. Khoá chính của bảng có thể lớn nên dùng `BIGINT` ngay từ đầu, vì đổi kiểu cột khoá trên bảng hàng trăm triệu dòng rất đắt.

### Chuỗi

| | PostgreSQL | MySQL (InnoDB) |
|---|---|---|
| `varchar(n)` | = `text` + CHECK độ dài | lưu inline, index được toàn bộ (tới giới hạn 3072 byte) |
| `text` | nén và đẩy ra TOAST tự động | có thể nằm ngoài trang, chỉ index prefix, sort dùng bảng tạm trên đĩa |

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Làm tròn tiền theo quy tắc nào?" — nêu `RoundingMode.HALF_EVEN` (banker's rounding) và làm tròn ở bước cuối, không ở từng bước.
- Ý Senior: kiểu cột là hợp đồng dài hạn; đổi kiểu sau này cần migration online, nên chọn rộng vừa đủ ngay từ đầu.
- Ở PostgreSQL, giới hạn độ dài là quy tắc nghiệp vụ, có thể dùng `text` + `CHECK` để đổi giới hạn mà không viết lại bảng.
- **Hiểu lầm thường gặp:** `INT(11)` chứa được số 11 chữ số, hay `varchar(255)` "nhanh hơn" `text` ở PostgreSQL.
