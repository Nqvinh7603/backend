---
title: "Vì sao Arrays.sort dùng thuật toán khác nhau cho int[] và Object[], và TimSort hoạt động thế nào?"
level: mid
access: pro
order: 170
tags: [sorting, jdk, timsort]
posts: [thuat-toan-co-ban-phan-2, bai-tap-de-quy-va-sap-xep, thuat-toan-co-ban]
related: [merge-sort-vs-quicksort, stable-sort, comparator-contract-pitfalls]
---

## Trả lời ngắn

`Arrays.sort(int[])` dùng dual-pivot quicksort: nhanh, tại chỗ, không cần ổn định vì hai số nguyên thuỷ bằng nhau không phân biệt được. `Arrays.sort(Object[])` và `List.sort` dùng TimSort vì object cần sort **ổn định** (Javadoc bảo đảm), và TimSort cho O(n log n) worst case, đạt gần O(n) với dữ liệu đã sắp một phần — rất phổ biến trong thực tế.

## Giải thích sâu

### TimSort

1. Quét mảng tìm các **run** — đoạn đã tăng (hoặc giảm nghiêm ngặt thì đảo lại).
2. Run ngắn hơn `minRun` (32–64) được kéo dài bằng **binary insertion sort**: với mảng nhỏ, insertion sort thắng nhờ hằng số nhỏ và cache tốt, dù O(n²).
3. Đẩy run lên stack, merge theo các bất biến kích thước để các lần merge cân bằng.
4. **Galloping**: khi một run liên tục "thắng", chuyển sang tìm kiếm mũ để copy cả khối thay vì so từng phần tử.

Dữ liệu thật thường gần sắp xếp: log theo thời gian, list đã sort rồi thêm vài phần tử. TimSort với dữ liệu đã sắp chỉ cần n − 1 phép so sánh. Bộ nhớ phụ tối đa n/2.

### Dual-pivot quicksort cho nguyên thuỷ

Hai pivot chia mảng thành ba phần, ít lần truy cập bộ nhớ hơn quicksort cổ điển. Mảng nhỏ chuyển sang insertion sort; JDK 14+ còn chuyển sang heap sort khi đệ quy quá sâu để tránh O(n²).

### parallelSort trong web service

`Arrays.parallelSort` chia mảng và sort trên `ForkJoinPool.commonPool()`. Chỉ có lợi với mảng lớn (từ vài trăm nghìn phần tử trở lên; dưới 8192 phần tử thì chạy tuần tự). Trong web service, common pool dùng chung với parallel stream và `CompletableFuture` mặc định, nên một request sort lớn có thể chiếm hết core và làm tăng latency của request khác. Thường tốt hơn là sort tuần tự, hoặc đẩy việc nặng sang DB (`ORDER BY` có index) hay batch job.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói được vì sao insertion sort vẫn có trong thư viện chuẩn: hằng số nhỏ, adaptive, ổn định, tại chỗ.
- Hỏi tiếp: vì sao TimSort ném "violates its general contract"? Nó dựa vào tính bắc cầu khi galloping, comparator sai làm hỏng bất biến.
- **Hiểu lầm thường gặp:** `Arrays.sort(Integer[])` dùng quicksort như `int[]`. `Integer[]` là mảng object nên dùng TimSort, chậm hơn đáng kể do boxing và pointer.
