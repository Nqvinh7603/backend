---
title: "Cần sắp xếp file 100 GB trên máy chỉ có 8 GB RAM thì làm thế nào?"
level: senior
access: pro
order: 250
tags: [sorting, external-sort, big-data]
posts: [thuat-toan-co-ban-phan-2]
related: [merge-sort-vs-quicksort, heap-priorityqueue-top-k]
---

## Trả lời ngắn

Dùng external merge sort hai pha. Pha 1: đọc từng khối vừa RAM (ví dụ ~4–6 GB để chừa chỗ cho JVM và buffer), sort trong bộ nhớ, ghi ra đĩa thành một "run" đã sắp — khoảng 20 run. Pha 2: k-way merge các run bằng min-heap kích thước k, mỗi run một buffer đọc tuần tự, ghi kết quả ra file đích. Tổng cộng chỉ đọc/ghi toàn bộ dữ liệu khoảng hai lần, và nút thắt là I/O đĩa chứ không phải CPU.

## Giải thích sâu

### Tính toán

- 100 GB / 5 GB mỗi run ≈ 20 run. Merge 20 đường một lần là đủ: mỗi run buffer ~100 MB, tổng ~2 GB.
- Nếu số run quá nhiều (ví dụ hàng nghìn) khiến buffer mỗi run quá nhỏ → đọc ngẫu nhiên nhiều, thì merge nhiều tầng.
- I/O: ~2 lần đọc + 2 lần ghi 100 GB. SSD 500 MB/s → khoảng 15 phút; HDD chậm hơn nhiều, nên phải đọc/ghi tuần tự theo khối lớn.

### Tối ưu

- **Replacement selection** ở pha 1: dùng heap để tạo run dài trung bình gấp đôi RAM, giảm số run.
- Nén run tạm (LZ4) khi CPU dư và đĩa chậm.
- Sort theo khoá cố định độ dài, hoặc chỉ sort cặp (khoá, offset) nếu bản ghi lớn.
- Song song hoá pha 1 trên nhiều core; tránh tạo hàng triệu object nhỏ trong Java (dùng `ByteBuffer`, mảng nguyên thuỷ) để GC không làm chậm.
- Ghi file đích vào đĩa khác với file nguồn để tránh tranh chấp đầu đọc.

### Có cần tự viết không

Thường là không: `sort` của GNU coreutils đã làm external sort (`sort -S 6G -T /tmp --parallel=8`). Với dữ liệu lặp lại hằng ngày, đưa vào Spark/BigQuery hoặc nạp vào DB rồi `ORDER BY`/tạo index. Trường hợp chỉ cần top K hoặc đếm theo khoá thì không cần sort toàn bộ: heap kích thước K hoặc hash aggregate là đủ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Bắt đầu bằng hỏi lại: định dạng bản ghi, khoá sort, có trùng không, cần ổn định không, chạy một lần hay định kỳ.
- Ý ghi điểm Senior: liên hệ với cách DB sort khi vượt `work_mem` (PostgreSQL ghi temp file và merge) và compaction trong LSM-tree.
- **Hiểu lầm thường gặp:** chỉ cần tăng heap hoặc dùng memory-mapped file rồi sort như bình thường. Truy cập ngẫu nhiên trên 100 GB qua page cache gây thrashing, chậm hơn external sort nhiều lần.
