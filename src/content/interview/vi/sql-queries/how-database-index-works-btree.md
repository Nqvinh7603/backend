---
title: "Index là gì, vì sao làm truy vấn nhanh hơn, và vì sao database dùng B+tree?"
level: junior
access: free
order: 300
tags: [index, b-tree]
posts: [database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [composite-index-leftmost-prefix, why-index-not-used-sargable-query, clustered-index-vs-heap-table]
---

## Trả lời ngắn

Index là cấu trúc dữ liệu phụ, sắp xếp sẵn giá trị của một hoặc vài cột kèm con trỏ tới dòng, giúp tìm dòng bằng vài lần đọc page thay vì quét cả bảng. Database dùng B+tree vì cây rất "thấp và rộng": mỗi node là một page 8–16 KB chứa hàng trăm khoá, nên bảng một tỉ dòng chỉ cần 3–4 tầng, và các lá nối với nhau giúp quét khoảng và `ORDER BY` hiệu quả.

## Giải thích sâu

**Vì sao không dùng cây nhị phân?** Mỗi node chỉ có 2 nhánh → bảng 1 tỉ dòng cao ~30 tầng, mỗi tầng có thể là một lần đọc đĩa ngẫu nhiên. B+tree với fan-out ~500 cần log₅₀₀(10⁹) ≈ 3–4 tầng, và tầng gốc/nhánh thường nằm sẵn trong RAM.

**B+tree khác B-tree:** dữ liệu (hoặc con trỏ dòng) chỉ nằm ở lá, node trong chỉ chứa khoá định hướng → nhiều khoá hơn mỗi page, cây thấp hơn. Các lá liên kết thành danh sách → `BETWEEN`, `>`, `ORDER BY ... LIMIT` chỉ cần tìm điểm đầu rồi đi tuần tự.

B+tree hỗ trợ: `=`, `<`, `>`, `BETWEEN`, `IN`, `LIKE 'abc%'`, `ORDER BY`, `MIN/MAX`. Không hỗ trợ tốt: `LIKE '%abc'`, hàm bọc cột, phủ định `<>`.

**Cái giá của index — khi nào không nên thêm:**

- Mỗi `INSERT/UPDATE/DELETE` phải cập nhật mọi index liên quan; bảng 10 index ghi chậm hẳn.
- Tốn dung lượng và chiếm chỗ trong buffer pool.
- Cột có độ chọn lọc thấp (`gender`, `is_active` 95% true) gần như vô dụng: planner sẽ quét bảng.
- Bảng nhỏ vài nghìn dòng: quét tuần tự đã đủ nhanh.
- Index trùng lặp: `(a)` thừa khi đã có `(a, b)`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói con số cụ thể (page 8 KB PostgreSQL, 16 KB InnoDB, 3–4 tầng) tạo ấn tượng tốt.
- Hỏi tiếp: "Index có làm chậm ghi không?" → có, mỗi index thêm một lần ghi và WAL.
- Dùng `pg_stat_user_indexes` (idx_scan = 0) để tìm index không ai dùng.
- **Hiểu lầm thường gặp:** "B+tree bị mất cân bằng nên phải rebuild định kỳ" — B+tree luôn cân bằng; rebuild chỉ để xử lý bloat.
