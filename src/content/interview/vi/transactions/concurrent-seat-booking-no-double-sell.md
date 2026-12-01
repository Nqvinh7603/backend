---
title: "Thiết kế giữ chỗ/đặt vé sao cho không bao giờ bán một ghế cho hai người khi đồng thời?"
level: senior
access: pro
order: 350
subtopic: concurrency-control
tags: [booking, concurrency, system-design]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, orm-va-jpa-phan-2]
related: [check-then-act-race-get-or-create, select-for-update-skip-locked, database-deadlock-prevention, double-entry-ledger-design]
quiz:
  question: "READ COMMITTED: hai người cùng gửi `UPDATE seats SET status = 'HELD' WHERE id = ? AND status = 'AVAILABLE'`. Kết quả?"
  options:
    - "Một bên được 1 dòng; bên kia chờ khoá, đánh giá lại `WHERE`, được 0 dòng"
    - "Cả hai được 1 dòng, vì READ COMMITTED không chặn được, cần SERIALIZABLE"
    - "Bên thứ hai luôn bị lỗi deadlock và phải retry"
    - "Cả hai được 0 dòng vì khoá lẫn nhau"
  answer: 0
  why: "UPDATE khoá dòng rồi đánh giá lại `WHERE` trên bản mới nhất đã commit, nên bên sau thấy `HELD` và được 0 dòng. Vì vậy chỉ cần kiểm số dòng bị ảnh hưởng, không cần SERIALIZABLE."
---

## Trả lời ngắn

Đẩy tính đúng xuống database bằng **một UPDATE có điều kiện** (`status = 'AVAILABLE'`, hoặc `held + ? <= capacity`) rồi **kiểm tra số dòng bị ảnh hưởng**. Thêm **unique constraint** làm lớp chặn cuối, giữ chỗ **có hạn**, và **idempotency key** cho request.

```mermaid
flowchart TD
  A["Khách A và B<br/>cùng giữ ghế 5A"] --> U["UPDATE ... WHERE<br/>status = 'AVAILABLE'"]
  U -->|"A tới trước"| H["A: 1 dòng, HELD"]
  U -->|"B chờ khoá, re-check WHERE"| Z["B: 0 dòng, hết ghế"]
  H --> C["UNIQUE trên vé đã xuất<br/>chốt chặn cuối"]
```

**3 ý phải nói:**

1. **Một UPDATE có điều kiện**, 0 dòng là đã có người giữ; đúng ngay ở **READ COMMITTED** vì UPDATE khoá dòng rồi **đánh giá lại `WHERE`**.
2. Lớp chặn cuối: **`UNIQUE(flight_id, seat_no)`**, `CHECK (held <= capacity)`; **idempotency key** để retry không giữ thêm.
3. Transaction **cực ngắn**, giữ chỗ **có hạn**: truy vấn ghế trống coi **`expires_at < now()` là trống**, nên job dọn 30–60 giây không ảnh hưởng tính đúng.

## 1. Câu giữ chỗ trông thế nào?

```sql
-- ghế cụ thể
UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ?
WHERE id = ? AND status = 'AVAILABLE';        -- 0 dòng = đã có người giữ

-- chỗ theo số lượng
UPDATE allotment SET held = held + ?
WHERE id = ? AND held + ? <= capacity;
```

## 2. Vì sao đúng ở READ COMMITTED mà không cần khoá trước?

UPDATE **khoá dòng**. Dòng đang bị transaction khác sửa thì nó **chờ**, rồi **đánh giá lại `WHERE`** trên phiên bản mới nhất đã commit (PostgreSQL re-check, InnoDB current read). Người đến sau thấy `HELD` nên cập nhật 0 dòng.

## 3. Các lớp bảo vệ là gì?

1. **UPDATE có điều kiện** (hoặc `FOR UPDATE` theo thứ tự id khi giữ nhiều ghế).
2. **Constraint**: `UNIQUE(flight_id, seat_no)` trên bảng vé đã xuất, `CHECK (held <= capacity)`.
3. **Idempotency key**: retry không giữ thêm.
4. **Đối soát định kỳ** phát hiện bất thường.

## 4. Hết hạn giữ chỗ xử lý sao?

- Job mỗi **30–60 giây** trả ghế quá hạn là đủ với phần lớn nghiệp vụ, miễn truy vấn "ghế trống" coi **`expires_at < now()` là trống**: độ trễ của job không ảnh hưởng tính đúng.
- Hàng giá trị cao, cực khan (vé sự kiện): kiểm tra hạn ngay trong câu UPDATE thanh toán.

## Câu hỏi nối tiếp

- **Tự xếp ghế cho khách?** `SKIP LOCKED` để mỗi request lấy một ghế trống khác nhau.
- **Tách dữ liệu thế nào?** Trạng thái giữ chỗ (ngắn hạn) riêng với vé đã xuất (bất biến) và sổ cái tiền.
- **Hàng trăm người cùng giành một chuyến?** Xem phần gập bên dưới.
- **Bẫy:** "Kiểm tra còn ghế trong code rồi lưu là đủ nếu có `@Transactional`." Đó chính là check-then-act.

::::deep[Chịu tải dồn vào một chuyến (dịp Tết)]
Vấn đề là **tranh chấp trên một dòng**, không phải thông lượng tổng. Giữ transaction chỉ gồm UPDATE + INSERT; tính giá và gọi dịch vụ ngoài làm trước; tác dụng phụ đi qua outbox; đặt `lock_timeout`. Bộ đếm một dòng có thông lượng tối đa khoảng **1 / thời gian giữ khoá** (giữ 5 ms thì khoảng 200 lượt/giây). Đo thấy không đủ thì trừ trước trên Redis có TTL, hoặc đặt hàng đợi ảo trước trang đặt vé. Load test phải dồn vào **đúng một chuyến**, không rải đều.
::::
