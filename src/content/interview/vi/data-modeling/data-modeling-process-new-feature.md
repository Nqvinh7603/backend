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

1. **Truy vấn trước, bảng sau**: mỗi truy vấn kèm tần suất và độ trễ mục tiêu.
2. **3NF làm nền**; khoá tự nhiên chỉ khi ngắn, ổn định, còn lại **surrogate + unique**.
3. Mỗi truy vấn nóng phải có index; **phi chuẩn hoá** phải có số đo và cơ chế đồng bộ.

## 1. Các bước theo thứ tự?

1. **Liệt kê access pattern**: truy vấn đọc, lệnh ghi, tần suất, độ trễ mục tiêu.
2. **Gom trường thành entity**, phân loại bảng.
3. **Chuẩn hoá tới 3NF**.
4. **Chọn khoá** cho từng bảng.
5. **Kiểm từng truy vấn nóng** với index; thiếu thì cân nhắc phi chuẩn hoá.

## 2. Phân loại bảng thế nào?

| Loại | Đặc điểm | Ví dụ |
|---|---|---|
| Entity | Có danh tính, vòng đời, `status` đổi theo thời gian | Đơn hàng, bài viết |
| Relation | Nối N–N, PK ghép | `(user_id, course_id)` |
| Config/danh mục | Ít đổi, không có vòng đời đáng kể | Quốc gia, tiền tệ |

Entity dùng surrogate key và đủ audit columns; danh mục hợp với khoá tự nhiên và cache ở ứng dụng.

## 3. Khoá tự nhiên hay surrogate?

Chọn theo **tính chất dữ liệu**:

- **Mã sân bay IATA**: ngắn, ổn định, có nghĩa với hệ thống ngoài: làm PK tốt, khỏi JOIN chỉ để hiện mã.
- **Chuyến bay**: số hiệu lặp mỗi ngày, giờ bay đổi khi delay: dùng `id` + `UNIQUE (flight_no, departure_date)`.

Giá trị **có thể đổi** thì không nên là PK được hàng triệu dòng tham chiếu.

## 4. Khi nào phi chuẩn hoá?

Dấu hiệu: truy vấn nóng **lọc ở bảng này, sắp xếp ở bảng kia**, không composite index nào phục vụ trọn. Ví dụ feed theo quốc gia của tác giả: thêm `post.author_country` + index `(author_country, created_at)`, giảm từ hơn 100.000 buffer xuống vài chục.

Điều kiện:

- Dữ liệu nguồn **ít đổi**.
- **Một** cơ chế đồng bộ duy nhất (cùng transaction, trigger hoặc event).
- Có **job đối soát**.

## Câu hỏi nối tiếp

- **Checklist trước khi chốt?** Index cho truy vấn nóng; lượng dữ liệu sau 1–3 năm; cột nào nullable và vì sao; `UNIQUE`/`CHECK` cho luật nghiệp vụ; cách migrate khi đổi.
- **Khi nào thêm cột dư thừa?** Trả lời bằng ví dụ có số đo (buffer, latency) trước và sau.
- **Bẫy:** Chuẩn hoá tối đa luôn đúng, hoặc phi chuẩn hoá "cho nhanh" mà không có cơ chế giữ đồng bộ.
