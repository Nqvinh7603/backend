---
title: "Bạn bắt đầu thiết kế schema cho một tính năng mới thế nào?"
level: mid
access: pro
order: 1070
tags: [data-modeling, normalization, schema]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay]
related: [foreign-keys-and-relationship-tables, audit-columns-soft-delete-triggers, json-column-vs-relational-columns]
---

## Trả lời ngắn

Bắt đầu từ truy vấn, không từ bảng: liệt kê các truy vấn đọc và lệnh ghi chính, mỗi cái kèm tần suất và mục tiêu độ trễ. Sau đó gom trường thành entity, phân loại bảng (entity, relation, support, config), chuẩn hoá tới 3NF làm nền, chọn khoá, rồi kiểm từng truy vấn nóng xem có index phục vụ được không. Chỗ nào không phục vụ được mới phi chuẩn hoá có chủ đích.

## Giải thích sâu

### Phân loại bảng

- **Entity**: có danh tính và vòng đời, `status` đổi theo thời gian (đơn hàng, bài viết). Dùng surrogate key, đủ audit columns.
- **Relation**: nối N–N, PK ghép.
- **Config/danh mục**: ít đổi, không có vòng đời đáng kể (quốc gia, tiền tệ); hợp với khoá tự nhiên và cache ở ứng dụng.

### Khoá tự nhiên hay surrogate

Chọn theo tính chất dữ liệu: mã sân bay IATA ngắn, ổn định, có nghĩa với hệ thống ngoài nên làm PK tốt và tránh JOIN chỉ để hiển thị mã. Chuyến bay thì số hiệu lặp mỗi ngày, giờ cất cánh đổi khi delay, nên dùng `id` tự tăng + `UNIQUE (flight_no, departure_date)`. Giá trị có thể đổi thì không nên là PK được tham chiếu từ hàng triệu dòng.

### Phi chuẩn hoá có chủ đích

Dấu hiệu: truy vấn nóng lọc ở bảng này nhưng sắp xếp ở bảng kia, nên không composite index nào phục vụ trọn. Ví dụ feed theo quốc gia của tác giả: thêm `post.author_country` và index `(author_country, created_at)` giảm từ hơn 100.000 buffer xuống vài chục. Điều kiện: dữ liệu nguồn ít đổi, **một** cơ chế đồng bộ duy nhất (trong cùng transaction, trigger hoặc event), và job đối soát.

### Checklist trước khi chốt

Mỗi truy vấn nóng có index; lượng dữ liệu sau 1–3 năm; cột nào nullable và vì sao; ràng buộc `UNIQUE`/`CHECK` cho quy tắc nghiệp vụ; cách migrate khi đổi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Khi nào bạn thêm cột dư thừa?" — trả lời bằng ví dụ có số đo (buffer, latency) trước và sau.
- Ý Senior: ghi lại access pattern trong tài liệu thiết kế; schema được review cùng danh sách truy vấn.
- Đặt quy tắc nghiệp vụ thành ràng buộc DB thay vì chỉ ở code.
- **Hiểu lầm thường gặp:** chuẩn hoá tối đa luôn đúng, hoặc phi chuẩn hoá "cho nhanh" mà không có cơ chế giữ đồng bộ.
