---
title: "Bạn bắt đầu thiết kế schema cho một tính năng mới thế nào?"
level: mid
access: pro
order: 160
subtopic: schema-basics
tier: extended
tags: [data-modeling, normalization, schema]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay]
related: [foreign-keys-and-relationship-tables, audit-columns-soft-delete-triggers, json-column-vs-relational-columns]
quiz:
  question: "Bắt đầu thiết kế schema cho một tính năng mới, bước đầu tiên nên làm là gì?"
  options:
    - "Liệt kê truy vấn đọc/ghi chính kèm tần suất và độ trễ mục tiêu"
    - "Vẽ ERD đủ mọi thực thể rồi mới nghĩ tới truy vấn"
    - "Denormalize sẵn để sau này khỏi phải JOIN"
    - "Tạo index cho mọi cột để truy vấn nào cũng nhanh"
  answer: 0
  why: "Truy vấn quyết định bảng và index cần có, nên đi trước. Vẽ bảng trước dễ ra schema đẹp mà không phục vụ được đường đọc nóng; denormalize thì chỉ làm khi đã đo."
  wrong:
    - "ERD cho biết dữ liệu có gì, chưa cho biết nó được đọc thế nào; dễ ra schema đẹp mà không phục vụ được đường đọc nóng."
    - "Denormalize là thêm dữ liệu dư thừa phải giữ đồng bộ; chỉ làm khi đã đo được JOIN là chỗ chậm."
    - "Mỗi index làm chậm mọi lệnh ghi và tốn chỗ. Chưa biết truy vấn thì cũng chưa biết index nào cần."
---

## Trả lời ngắn

Bắt đầu từ truy vấn: liệt kê các lệnh đọc, ghi chính kèm tần suất và độ trễ mục tiêu. Sau đó mới dựng bảng, chuẩn hoá tới 3NF và kiểm index.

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
3. Denormalize phải có số đo.

## 1. Từ danh sách truy vấn tới bảng và index

Tính năng là feed theo quốc gia. Viết ra trước câu "lấy 20 bài mới nhất của tác giả ở Việt Nam", kèm số lần gọi và thời gian cho phép. Từ đó mới suy ra bảng và index:

1. Liệt kê lệnh đọc, ghi, tần suất, độ trễ mục tiêu.
2. Gom trường thành bảng entity, bảng nối N–N, danh mục.
3. Chuẩn hoá tới 3NF.
4. Chọn khoá.
5. Đối chiếu từng truy vấn nóng với index.

## 2. Primary key phải là giá trị không đổi

Mã sân bay IATA như `SGN` ngắn và ổn định, nên làm primary key được. Số hiệu chuyến bay thì lặp lại mỗi ngày, còn giờ bay đổi khi delay. Bảng chuyến bay vì vậy dùng `id` tự sinh kèm `UNIQUE (flight_no, departure_date)`.

Primary key mà đổi thì mọi dòng tham chiếu phải sửa theo.

## 3. Denormalize khi lọc và sắp xếp nằm ở hai bảng

Feed trên lọc ở bảng tác giả nhưng sắp xếp theo `created_at` của bảng bài viết, nên không index nào phủ được. Chép quốc gia sang `post.author_country` rồi tạo index `(author_country, created_at)` thì DB đọc thẳng 20 dòng đầu.

Chỉ làm khi dữ liệu nguồn ít đổi, có một cơ chế đồng bộ duy nhất và job đối soát.

## Câu hỏi nối tiếp

- **Kiểm gì trước khi chốt schema?** Index cho truy vấn nóng, lượng dữ liệu sau 1–3 năm, `UNIQUE`, `CHECK`.
- **Chứng minh denormalize đáng làm thế nào?** So độ trễ và số page đọc trước và sau.
- **Bẫy:** Chép thêm cột cho nhanh mà quên đồng bộ. Tác giả đổi quốc gia, bài cũ vẫn nằm ở feed cũ.
