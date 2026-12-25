---
title: "Cần sắp xếp file 100 GB trên máy chỉ có 8 GB RAM thì làm thế nào?"
level: senior
access: max
order: 620
subtopic: design-problems
tier: extended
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
  wrong:
    - "k run cộng lại vẫn là 100 GB, không vừa 8 GB RAM. Đó chính là lý do phải sort ngoài."
    - "`HashMap` không có thứ tự, nên không cho biết giá trị nhỏ nhất tiếp theo trong k run."
    - "Run đã sắp nên phần tử nhỏ nhất của nó luôn ở đầu, không cần tìm. Việc cần là chọn nhỏ nhất giữa k đầu run."
---

## Trả lời ngắn

**External merge sort**: sort từng khối vừa RAM, ghi ra đĩa thành **run** (đoạn đã sắp), rồi **gộp các run bằng min-heap**.

```mermaid
flowchart TD
  F["File 100 GB"] -->|"đọc khối ~4 GB"| S["Sort trong RAM"]
  S -->|"ghi ra đĩa"| R["~25 run đã sắp"]
  R --> H["k-way merge<br/>min-heap k phần tử"]
  H -->|"ghi tuần tự"| O["File đã sắp"]
```

**3 ý phải nói:**

1. Pha 1: chia khối, sort, ghi thành run.
2. Pha 2: min-heap k phần tử gộp k run.
3. Dữ liệu chỉ đọc/ghi khoảng hai lần.

## 1. Vì sao không sort thẳng trong RAM?

Giống xếp 100 thùng sách trong căn phòng chỉ chứa 8 thùng: xếp từng nhóm 8 thùng cho gọn, cất ra kho, rồi lấy dần cuốn nhỏ nhất ở đầu mỗi nhóm.

- File 100 GB, RAM 8 GB: sort từng khối ~4 GB, được ~25 run.
- Mỗi run giữ một buffer đọc tuần tự nhỏ.

## 2. Gộp các run thế nào?

Min-heap chứa phần tử đầu của mỗi run; lấy nhỏ nhất ra ghi, rồi nạp phần tử kế tiếp của run đó. Mỗi bước O(log k).

```java
var heap = new PriorityQueue<Head>(Comparator.comparing(Head::value));
runs.forEach(r -> heap.add(r.next()));
while (!heap.isEmpty()) { Head h = heap.poll(); out.write(h.value()); if (h.run().hasNext()) heap.add(h.run().next()); }
```

## 3. Tối ưu thêm thế nào?

- Đọc/ghi theo khối lớn (vài MB) để đĩa đọc tuần tự.
- Nén run tạm nếu CPU dư mà đĩa chậm.
- Nhiều run quá thì gộp nhiều lượt.

## Câu hỏi nối tiếp

- **Có cần tự viết không?** Thường không: `sort` của Linux, Spark hoặc database đã làm sẵn.
- **Vì sao không nạp hết run vào `ArrayList`?** Không đủ RAM, đó chính là lý do phải sort ngoài.
- **Bẫy:** "Nút thắt là CPU so sánh." Thường là I/O đĩa, nên tối ưu số lần đọc/ghi.
