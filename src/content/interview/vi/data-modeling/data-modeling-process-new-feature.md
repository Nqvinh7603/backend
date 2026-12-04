---
title: "Bạn bắt đầu thiết kế schema cho một tính năng mới thế nào?"
level: mid
access: pro
order: 160
subtopic: schema-basics
tags: [data-modeling, normalization, schema]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay]
related: [foreign-keys-and-relationship-tables, audit-columns-soft-delete-triggers, json-column-vs-relational-columns]
quiz:
  question: "Bắt đầu thiết kế schema cho một tính năng mới, bước đầu tiên nên làm là gì?"
  options:
    - "Liệt kê truy vấn đọc/ghi chính kèm tần suất và độ trễ mục tiêu"
    - "Vẽ ERD đủ mọi thực thể rồi mới nghĩ tới truy vấn"
    - "Phi chuẩn hoá sẵn để sau này khỏi phải JOIN"
    - "Tạo index cho mọi cột để truy vấn nào cũng nhanh"
  answer: 0
  why: "Truy vấn quyết định bảng và index cần có, nên đi trước. Vẽ bảng trước dễ ra schema đẹp mà không phục vụ được đường đọc nóng; phi chuẩn hoá thì chỉ làm khi đã đo."
---

## Trả lời ngắn

**Bắt đầu từ truy vấn, không từ bảng**: liệt kê đọc/ghi chính kèm **tần suất** và **độ trễ mục tiêu**, rồi mới dựng bảng, **chuẩn hoá tới 3NF** và kiểm index.

```mermaid
flowchart TD
  A["Liệt kê access pattern"] --> B["Gom thành entity"]
  B --> C["Chuẩn hoá tới 3NF"]
  C --> D["Chọn khoá"]
  D --> E{"Truy vấn nóng<br/>có index?"}
  E -->|"không đủ"| F["Phi chuẩn hoá<br/>có chủ đích"]
```

**3 ý phải nói:**

1. Truy vấn trước, bảng sau.
2. 3NF làm nền.
3. Phi chuẩn hoá phải có số đo.

## 1. Các bước theo thứ tự?

Giống thiết kế bếp: hỏi nhà hay nấu món gì trước, rồi mới chọn tủ và bếp.
1. Liệt kê truy vấn đọc, lệnh ghi, tần suất, độ trễ mục tiêu.
2. Gom trường thành bảng: entity (có vòng đời), bảng nối N–N, danh mục ít đổi.
3. Chuẩn hoá tới 3NF.
4. Chọn khoá cho từng bảng.
5. Kiểm từng truy vấn nóng với index.

## 2. Khoá tự nhiên hay khoá tự sinh?

- **Mã sân bay IATA**: ngắn, ổn định, có nghĩa: làm khoá chính tốt.
- **Chuyến bay**: số hiệu lặp mỗi ngày, giờ bay đổi khi delay: dùng `id` tự sinh + `UNIQUE (flight_no, departure_date)`.

Giá trị **có thể đổi** thì không nên làm khoá chính mà hàng triệu dòng tham chiếu tới.

## 3. Khi nào phi chuẩn hoá?

Khi truy vấn nóng **lọc ở bảng này, sắp xếp ở bảng kia** và không index nào phục vụ trọn. Ví dụ feed theo quốc gia tác giả: thêm `post.author_country` + index `(author_country, created_at)`.

Điều kiện:
- dữ liệu nguồn ít đổi;
- **một** cơ chế đồng bộ duy nhất;
- có job đối soát.

## Câu hỏi nối tiếp

- **Checklist trước khi chốt?** Index cho truy vấn nóng, lượng dữ liệu sau 1–3 năm, `UNIQUE`/`CHECK`.
- **Chứng minh phi chuẩn hoá đáng làm thế nào?** Số đo latency và số page đọc trước và sau.
- **Bẫy:** phi chuẩn hoá "cho nhanh" mà không có cơ chế giữ đồng bộ.
