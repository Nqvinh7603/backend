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

Dùng external merge sort: sort từng khối vừa RAM, ghi mỗi khối ra đĩa thành một run (đoạn đã sắp), rồi gộp các run bằng min-heap.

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

## 1. Pha 1 cắt file 100 GB thành khoảng 25 run

Đọc 4 GB đầu tiên vào RAM, sort, ghi ra `run-0`, rồi làm tiếp với 4 GB sau. Hết file thì trên đĩa có khoảng 25 run đã sắp.

Khối phải nhỏ hơn RAM khá nhiều vì một dòng text nạp thành `String` chiếm nhiều byte hơn trong file. Đĩa cũng phải trống thêm khoảng 100 GB cho các run tạm.

## 2. Pha 2 gộp 25 run bằng min-heap

Phần tử nhỏ nhất của cả file chắc chắn nằm ở đầu một run nào đó. Heap giữ 25 phần tử đầu: lấy cái nhỏ nhất ra ghi, rồi nạp phần tử kế tiếp của đúng run đó. Mỗi bước tốn O(log k).

```java
var heap = new PriorityQueue<Head>(Comparator.comparing(Head::value));
runs.forEach(r -> heap.add(r.next()));
while (!heap.isEmpty()) { Head h = heap.poll(); out.write(h.value()); if (h.run().hasNext()) heap.add(h.run().next()); }
```

Mỗi run chỉ cần một buffer đọc. Buffer 4 MB thì 25 run dùng hết 100 MB RAM.

## 3. Thời gian chủ yếu nằm ở đọc và ghi đĩa

Hai pha đọc 200 GB và ghi 200 GB, nên tối ưu thì bắt đầu từ đĩa. Đọc và ghi theo khối vài MB để đĩa chạy tuần tự, và nén run tạm nếu CPU còn dư. Khi số run nhiều tới mức buffer không vừa RAM thì gộp nhiều lượt, mỗi lượt thêm một lần đọc và ghi toàn bộ dữ liệu.

## Câu hỏi nối tiếp

- **Có cần tự viết không?** Thường không: `sort` của Linux, Spark hoặc database đã làm sẵn.
- **Vì sao không nạp hết run vào `ArrayList`?** Các run cộng lại vẫn là 100 GB, không vừa 8 GB RAM.
- **Bẫy:** Giảm số phép so sánh thường không giúp nhanh hơn mấy, vì CPU phải chờ đĩa. Giảm số lượt đọc/ghi trước.
