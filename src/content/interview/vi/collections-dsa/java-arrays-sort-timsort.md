---
title: "Vì sao Arrays.sort dùng thuật toán khác nhau cho int[] và Object[], và TimSort hoạt động thế nào?"
level: mid
access: pro
order: 240
subtopic: sorting-comparing
tags: [sorting, jdk, timsort]
posts: [thuat-toan-co-ban-phan-2, bai-tap-de-quy-va-sap-xep, thuat-toan-co-ban]
related: [merge-sort-vs-quicksort, comparator-contract-pitfalls]
quiz:
  question: "Vì sao `Arrays.sort(int[])` dùng dual-pivot quicksort còn `Arrays.sort(Object[])` dùng TimSort?"
  options:
    - "Object cần sort ổn định; hai `int` bằng nhau thì không phân biệt được"
    - "Quicksort không sort được object vì object không có `compareTo`"
    - "TimSort chỉ chạy được trên object vì cần đệ quy"
    - "Mảng `int` luôn nhỏ nên không cần O(n log n) worst case"
  answer: 0
  why: "Hai object bằng nhau theo comparator vẫn có thể khác nhau, nên giữ thứ tự ban đầu (ổn định) có ý nghĩa; với `int` thì không. TimSort ổn định, quicksort thì không."
---

## Trả lời ngắn

**`Arrays.sort(int[])` dùng dual-pivot quicksort** vì số nguyên thuỷ bằng nhau không phân biệt được, không cần ổn định. **Object dùng TimSort** vì cần sort **ổn định**; TimSort **O(n log n) worst case** và **gần O(n)** với dữ liệu đã sắp một phần.

```mermaid
flowchart TD
  S["Arrays.sort / List.sort"] --> T{"Kiểu phần tử?"}
  T -->|"int[], long[]..."| Q["Dual-pivot quicksort<br/>tại chỗ"]
  T -->|"Object[], List"| R["TimSort: tìm run"]
  R --> I["Run ngắn: binary<br/>insertion sort"]
  I --> M["Merge cân bằng<br/>+ galloping"]
```

**3 ý phải nói:**

1. **Primitive**: **dual-pivot quicksort**, không cần ổn định; **Object**: **TimSort**, ổn định (Javadoc bảo đảm).
2. **TimSort** = tìm **run** + **insertion sort** cho run ngắn + **merge** + **galloping**; gần **O(n)** với dữ liệu gần sắp.
3. **`parallelSort`** dùng **common pool**; cẩn thận khi gọi trong web service.

## 1. Vì sao hai thuật toán khác nhau?

| Tiêu chí | `int[]`, `long[]`... | `Object[]`, `List` |
|---|---|---|
| Thuật toán | dual-pivot quicksort | TimSort |
| Ổn định | không cần | bắt buộc |
| Bộ nhớ phụ | gần như không | tối đa n/2 |
| Worst case | O(n log n) nhờ chuyển sang heap sort (JDK 14+) | O(n log n) |

Ổn định quan trọng với object vì hai phần tử "bằng nhau" theo comparator vẫn là hai object khác nhau, và người dùng thường sort nhiều lượt theo nhiều tiêu chí.

## 2. TimSort chạy thế nào?

1. **Tìm run**: quét mảng tìm đoạn đã tăng (đoạn giảm nghiêm ngặt thì đảo lại).
2. **Kéo dài run ngắn**: run ngắn hơn `minRun` (32–64) được nối dài bằng **binary insertion sort**; với mảng nhỏ, insertion sort thắng nhờ hằng số nhỏ và cache tốt, dù O(n²).
3. **Merge cân bằng**: đẩy run lên stack, merge theo các bất biến kích thước.
4. **Galloping**: một run liên tục "thắng" thì chuyển sang tìm kiếm mũ để copy cả khối.

Dữ liệu đã sắp: chỉ **n − 1 phép so sánh**. Dữ liệu thật hay gần sắp: log theo thời gian, list đã sort rồi thêm vài phần tử.

## 3. Dual-pivot quicksort khác quicksort cổ điển ở đâu?

- **Hai pivot** chia mảng thành ba phần, ít lần truy cập bộ nhớ hơn.
- **Mảng nhỏ** chuyển sang insertion sort.
- **JDK 14+** chuyển sang heap sort khi đệ quy quá sâu, tránh O(n²).

## 4. Có nên `Arrays.parallelSort` trong web service?

Thường không.
- Nó sort trên **`ForkJoinPool.commonPool()`**, dùng chung với parallel stream và `CompletableFuture` mặc định.
- Chỉ có lợi với mảng lớn (từ vài trăm nghìn phần tử; dưới 8192 phần tử thì chạy tuần tự).
- Một request sort lớn có thể chiếm hết core, tăng latency request khác.

Tốt hơn: sort tuần tự, hoặc đẩy việc nặng sang DB (`ORDER BY` có index) hay batch job.

## Câu hỏi nối tiếp

- **Vì sao thư viện chuẩn vẫn dùng insertion sort?** Hằng số nhỏ, adaptive (nhanh hơn với dữ liệu gần sắp), ổn định, tại chỗ.
- **Vì sao TimSort ném "violates its general contract"?** Galloping dựa vào tính bắc cầu; comparator sai làm hỏng bất biến.
- **Bẫy:** "`Arrays.sort(Integer[])` dùng quicksort như `int[]`." `Integer[]` là mảng object nên dùng TimSort, chậm hơn đáng kể do boxing và pointer.
