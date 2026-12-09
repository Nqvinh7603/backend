# `Page` chạy `count(*)` mỗi trang, `OFFSET` càng sâu càng chậm

Trả về `Page` nên Spring Data chạy thêm một câu `count` với cùng điều kiện ở mỗi lần gọi, chỉ để hiện "Trang 3 / 120". Với merchant có 400.000 đơn `PAID` và `like '%...%'`, câu count đọc hết mọi dòng khớp, mỗi trang, kể cả khi bấm sang trang 2. `page` không có giới hạn trên: `page=20000` là `OFFSET 400000`, Postgres vẫn phải đọc rồi bỏ 400.000 dòng trước khi trả 20 dòng. Crawler hay script export đi hết các trang là tổng chi phí tăng theo bình phương.

Sửa: trả `Slice` (lấy `size + 1` dòng để biết còn trang sau) thay cho `Page`, hiện "Trang sau" thay cho tổng số trang, hoặc lấy tổng số ước lượng một lần. Dùng keyset pagination: `WHERE (created_at, id) < (:lastCreatedAt, :lastId)` với cursor từ dòng cuối trang trước.
