---
title: "Thiết kế giữ chỗ/đặt vé sao cho không bao giờ bán một ghế cho hai người khi đồng thời?"
level: senior
access: pro
order: 130
tags: [booking, concurrency, system-design]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, orm-va-jpa-phan-2]
related: [check-then-act-race-get-or-create, select-for-update-skip-locked, database-deadlock-prevention, double-entry-ledger-design]
---

## Trả lời ngắn

Đẩy tính đúng đắn xuống database bằng một thao tác nguyên tử: với ghế cụ thể, `UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ? WHERE id = ? AND status = 'AVAILABLE'` và kiểm tra số dòng bị ảnh hưởng; với chỗ theo số lượng, `UPDATE ... SET held = held + ? WHERE id = ? AND held + ? <= capacity`. Thêm unique constraint làm lớp chặn cuối, transaction giữ chỗ cực ngắn, giữ chỗ có hạn, và idempotency key cho request.

## Giải thích sâu

Vì sao UPDATE có điều kiện vẫn đúng ở READ COMMITTED dù không khoá trước: câu UPDATE khoá dòng; nếu dòng đang bị transaction khác sửa, nó chờ, rồi đánh giá lại điều kiện `WHERE` trên phiên bản mới nhất đã commit (PostgreSQL re-check, InnoDB current read). Người đến sau thấy `status = 'HELD'` nên cập nhật 0 dòng.

Các lớp bảo vệ:

1. UPDATE có điều kiện (hoặc `FOR UPDATE` theo thứ tự id khi giữ nhiều ghế) để chống check-then-act.
2. Constraint: `UNIQUE(flight_id, seat_no)` trên bảng vé đã xuất, `CHECK (held <= capacity)`.
3. Idempotency key cho request đặt chỗ để retry không giữ thêm.
4. Đối soát định kỳ phát hiện bất thường.

Hết hạn giữ chỗ: job định kỳ mỗi 30–60 giây trả ghế quá hạn là đủ với phần lớn nghiệp vụ, miễn là truy vấn "ghế trống" coi `expires_at < now()` là trống, để độ trễ của job không ảnh hưởng tính đúng. Cần chính xác tới giây khi giá trị cao hoặc tồn kho cực khan (vé sự kiện): kiểm tra hạn ngay trong câu UPDATE thanh toán.

Chịu tải dồn (chuyến bay dịp Tết, vài trăm người cùng lúc): vấn đề là tranh chấp trên một dòng, không phải thông lượng tổng. Giữ transaction chỉ gồm UPDATE + INSERT, tính giá và gọi ngoài làm trước, tác dụng phụ qua outbox; đặt `lock_timeout`. Bộ đếm một dòng có thông lượng tối đa khoảng 1/(thời gian giữ khoá); nếu đo thấy không đủ thì trừ trước trên Redis có TTL, hoặc hàng đợi ảo trước trang đặt vé. Load test phải dồn vào đúng một chuyến.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: tự xếp ghế cho khách? `SKIP LOCKED` để mỗi request lấy một ghế trống khác nhau.
- Ý Senior: tách trạng thái giữ chỗ (ngắn hạn) khỏi vé đã xuất (bất biến) và sổ cái tiền.
- **Hiểu lầm thường gặp:** kiểm tra "còn ghế" trong code rồi lưu là đủ nếu có `@Transactional`. Đó chính là check-then-act.
