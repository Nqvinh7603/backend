# Tìm kiếm không giới hạn số dòng

`getResultList()` không có `setMaxResults`: từ khoá một ký tự như "a" khớp gần hết bảng, 500.000 người dùng là 500.000 entity nạp vào heap cho một lần gõ phím. `lower(email) like '%a%'` có wildcard đầu và hàm bọc cột nên B-tree index không dùng được, Postgres quét cả bảng mỗi lần.

Sửa: `setMaxResults(50)` (hoặc `Pageable`), bắt từ khoá tối thiểu 2–3 ký tự. Cần tìm "chứa" trên bảng lớn thì dùng index trigram (`pg_trgm`, GIN) hoặc full-text, không dựa vào `like '%…%'`.
