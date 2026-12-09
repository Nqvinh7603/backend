# Id kiểu IDENTITY lặng lẽ tắt batch insert

`batch_size: 500` trông như đã batch insert, nhưng Hibernate không batch được INSERT cho entity dùng `GenerationType.IDENTITY`. Id chỉ có sau khi DB chạy INSERT, nên Hibernate chạy từng INSERT ngay lúc `save()` để đọc key về. 100.000 dòng vẫn là 100.000 câu lệnh riêng lẻ; setting này vô tác dụng với entity này và không có cảnh báo nào trong log.

Sửa: dùng sequence có pooled allocation: `@GeneratedValue(strategy = SEQUENCE, generator = "supplier_product_seq")` kèm `@SequenceGenerator(sequenceName = "supplier_product_id_seq", allocationSize = 50)`, và sequence đặt `INCREMENT BY 50` cho khớp. Khi đó Hibernate lấy 50 id mỗi lần và gửi insert theo lô 500. Với Postgres thêm `reWriteBatchedInserts=true` vào JDBC URL.
