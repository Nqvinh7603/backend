---
title: "Bạn xoá 50 triệu dòng dữ liệu cũ khỏi một bảng production đang chạy như thế nào?"
level: senior
access: pro
order: 320
tags: [data-cleanup, batch, soft-delete, database]
posts: [xoa-du-lieu-cu-an-toan]
related: [distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting, check-then-act-race-get-or-create]
---

## Trả lời ngắn

Không chạy một câu `DELETE` lớn: nó giữ lock lâu, phình undo/WAL, làm replica trễ và rollback rất lâu nếu bị huỷ. Thay vào đó xoá theo batch nhỏ (vài nghìn dòng) theo index, mỗi batch một transaction ngắn, có nghỉ giữa các batch, có thể dừng và chạy tiếp, và theo dõi replication lag. Nếu dữ liệu cần lưu, archive và xoá trong cùng transaction. Nếu bảng được thiết kế theo partition thời gian, `DROP PARTITION` gần như tức thì và là cách tốt nhất.

## Giải thích sâu

Soft delete (đặt `deleted_at`) giữ được lịch sử và khôi phục được, nhưng bảng vẫn phình, index lớn dần, mọi query phải nhớ lọc, và nghĩa vụ pháp lý (quyền được xoá dữ liệu cá nhân) đòi xoá thật. Vì vậy vẫn cần job hard delete cho dữ liệu quá hạn lưu trữ.

Một batch an toàn (PostgreSQL):

```sql
WITH batch AS (
  SELECT id FROM audit_log
  WHERE created_at < now() - interval '180 days'
  ORDER BY id LIMIT 5000
  FOR UPDATE SKIP LOCKED
), moved AS (
  INSERT INTO audit_log_archive SELECT a.* FROM audit_log a JOIN batch b ON a.id = b.id
)
DELETE FROM audit_log a USING batch b WHERE a.id = b.id;
```

- **Archive và xoá cùng transaction:** nếu tách ra, crash ở giữa sẽ mất dữ liệu (đã xoá mà chưa archive) hoặc archive trùng.
- **`FOR UPDATE SKIP LOCKED`:** bỏ qua dòng đang bị transaction khác khoá thay vì chờ, nên job không chặn traffic và nhiều worker có thể chạy song song không giẫm lên nhau.
- **Chọn batch size:** bắt đầu nhỏ (1.000–5.000), đo thời gian mỗi batch, giữ dưới khoảng 1 giây và lock wait thấp; tự giảm khi replica lag vượt ngưỡng. Cần index trên `created_at`.
- **Vận hành:** chạy giờ thấp điểm, ShedLock để chỉ một node chạy, metric số dòng đã xoá và `last_success`, công tắc tắt khẩn cấp qua config, chạy thử trên bản sao và dry-run đếm trước.

Sau khi xoá lượng lớn, PostgreSQL cần `VACUUM` (autovacuum có thể không theo kịp), MySQL có thể cần `OPTIMIZE TABLE` để thu hồi dung lượng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: nếu phải xoá 90% bảng? Tạo bảng mới chứa 10% giữ lại, rồi đổi tên (cần xử lý ghi đồng thời, ví dụ bằng `gh-ost`/`pg_repack`).
- Ý ghi điểm Senior: đề xuất partition theo tháng cho bảng log/sự kiện ngay từ thiết kế để việc dọn dẹp chỉ là drop partition.
- Kiểm tra foreign key và cascade: xoá cha có thể kéo theo hàng triệu dòng con.
- **Hiểu lầm thường gặp:** "xoá theo `OFFSET`". Mỗi batch sau phải quét lại phần đã xoá; luôn đi theo khoá (`id > :last`) hoặc điều kiện có index.
