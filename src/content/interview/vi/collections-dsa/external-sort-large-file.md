---
title: "Cần sắp xếp file 100 GB trên máy chỉ có 8 GB RAM thì làm thế nào?"
level: senior
access: pro
order: 620
subtopic: design-problems
tags: [sorting, external-sort, big-data]
posts: [thuat-toan-co-ban-phan-2]
related: [merge-sort-vs-quicksort, heap-priorityqueue-top-k]
quiz:
  question: "Sắp file 100 GB trên máy 8 GB RAM bằng external merge sort. Ở pha merge, gộp k run đã sắp bằng gì?"
  options:
    - "Nạp cả k run vào một `ArrayList` rồi `Collections.sort`"
    - "Min-heap k phần tử, mỗi run một buffer đọc tuần tự"
    - "`HashMap` từ giá trị sang run để tra cứu O(1)"
    - "Binary search trên từng run để tìm phần tử nhỏ nhất"
  answer: 1
  why: "Heap k phần tử cho phần tử nhỏ nhất trong O(log k) và chỉ cần một buffer nhỏ cho mỗi run. Nạp hết các run vào RAM là không làm được, đó chính là lý do phải sort ngoài."
---

## Trả lời ngắn

Dùng **external merge sort hai pha**: sort từng khối vừa RAM rồi ghi ra đĩa thành **run**, sau đó **k-way merge** các run bằng **min-heap**. Dữ liệu chỉ đọc/ghi khoảng **hai lần**; nút thắt là **I/O đĩa**.

```mermaid
flowchart TD
  F["File 100 GB"] -->|"đọc khối ~4–6 GB"| S["Sort trong RAM"]
  S -->|"ghi ra đĩa"| R["~20 run đã sắp"]
  R --> H["k-way merge<br/>min-heap k phần tử"]
  H -->|"ghi tuần tự"| O["File đã sắp"]
```

**3 ý phải nói:**

1. **Pha 1**: đọc khối vừa RAM (chừa chỗ cho JVM và buffer), sort, ghi thành **run** đã sắp.
2. **Pha 2**: **k-way merge** bằng **min-heap** kích thước k, mỗi run một buffer đọc tuần tự.
3. Đọc/ghi ~**2 lần**, **I/O là nút thắt**; ưu tiên công cụ có sẵn (`sort`, Spark, DB) trước khi tự viết.

## 1. Làm rõ đề trước?

- Định dạng bản ghi, khoá sort.
- Có bản ghi trùng không, có cần sort ổn định không.
- Chạy một lần hay định kỳ.

## 2. Tính toán ra sao?

- **Số run**: 100 GB / 5 GB mỗi run ≈ 20 run.
- **Merge**: 20 đường một lần là đủ; buffer ~100 MB mỗi run, tổng ~2 GB.
- **Quá nhiều run** (hàng nghìn) thì buffer mỗi run nhỏ, đọc ngẫu nhiên nhiều: merge nhiều tầng.
- **I/O**: ~2 lần đọc + 2 lần ghi 100 GB. SSD 500 MB/s mất khoảng 15 phút; HDD chậm hơn nhiều, nên đọc/ghi tuần tự theo khối lớn.

## 3. Tối ưu thêm thế nào?

- **Replacement selection** ở pha 1: dùng heap để tạo run dài trung bình gấp đôi RAM, giảm số run.
- **Nén run tạm** (LZ4) khi CPU dư và đĩa chậm.
- **Bản ghi lớn**: chỉ sort cặp (khoá, offset), hoặc khoá cố định độ dài.
- **Song song hoá pha 1** trên nhiều core; tránh hàng triệu object nhỏ trong Java (dùng `ByteBuffer`, mảng nguyên thuỷ) để GC không làm chậm.
- **File đích ở đĩa khác** file nguồn để tránh tranh chấp.

## 4. Có cần tự viết không?

Thường là không.
- **`sort` của GNU coreutils** đã làm external sort: `sort -S 6G -T /tmp --parallel=8`.
- **Dữ liệu định kỳ**: đưa vào Spark/BigQuery, hoặc nạp vào DB rồi `ORDER BY`/tạo index.
- **Chỉ cần top K hoặc đếm theo khoá**: không cần sort toàn bộ; heap kích thước K hoặc hash aggregate là đủ.

## Câu hỏi nối tiếp

- **Database làm gì khi sort vượt bộ nhớ?** PostgreSQL vượt `work_mem` thì ghi temp file và merge; compaction trong LSM-tree cũng là merge các run đã sắp.
- **Merge k run có chi phí bao nhiêu?** Mỗi phần tử một lần lấy ra/đưa vào heap: O(N log k).
- **Bẫy:** "Tăng heap hoặc mmap file rồi sort như thường." Truy cập ngẫu nhiên 100 GB qua page cache gây thrashing, chậm hơn external sort nhiều lần.
