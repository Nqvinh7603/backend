---
title: "Làm sao nhận ra bài quy hoạch động, và memoization khác tabulation thế nào?"
level: mid
access: pro
order: 190
tags: [dynamic-programming, recursion]
posts: [do-thi-va-quy-hoach-dong, bai-tap-de-quy-va-sap-xep, de-quy-va-tim-kiem-nhi-phan]
related: [recursion-base-case-stack-overflow, big-o-complexity]
---

## Trả lời ngắn

Một bài là quy hoạch động khi có hai tính chất: **bài toán con chồng lấn** (cùng bài con bị tính lại nhiều lần) và **cấu trúc con tối ưu** (lời giải tốt nhất ghép từ lời giải tốt nhất của bài con). Memoization là top-down: giữ đệ quy, cache kết quả theo tham số. Tabulation là bottom-up: điền bảng theo thứ tự từ bài con nhỏ nhất, không đệ quy, dễ tối ưu bộ nhớ.

## Giải thích sâu

### Fibonacci: từ O(2ⁿ) xuống O(n)

Fibonacci đệ quy thuần có hệ thức T(n) = T(n−1) + T(n−2) + O(1), tăng như φⁿ ≈ 1.618ⁿ — fib(50) cần hàng chục tỷ lời gọi. So sánh: lũy thừa nhanh có T(n) = T(n/2) + O(1) = O(log n), vì mỗi bước chỉ gọi **một** bài con kích thước một nửa.

```java
long fibMemo(int n, long[] memo) {            // top-down
    if (n <= 1) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}
long fibTab(int n) {                          // bottom-up, O(1) bộ nhớ
    long a = 0, b = 1;
    for (int i = 0; i < n; i++) { long t = a + b; a = b; b = t; }
    return a;
}
```

| | Memoization | Tabulation |
|---|---|---|
| Hướng | top-down | bottom-up |
| Tính bài con | chỉ những cái cần | tất cả |
| Rủi ro | tràn stack khi sâu | phải tự xác định thứ tự |
| Tối ưu bộ nhớ | khó | dễ (giữ vài hàng cuối) |

### Quy trình

Định nghĩa trạng thái (`dp[i][j]` nghĩa là gì) → công thức chuyển → base case → thứ tự tính → tối ưu bộ nhớ. Dấu hiệu nhận biết: "đếm số cách", "min/max chi phí", "có thể đạt được không" trên dãy, chuỗi, lưới.

### Hai chuỗi 100.000 ký tự

LCS/edit distance dùng bảng m × n = 10¹⁰ ô: hàng chục GB, không khả thi. Nếu chỉ cần **giá trị** thì giữ hai hàng, O(min(m, n)) bộ nhớ. Cần cả **đường đi** (diff) thì dùng Hirschberg (chia để trị, O(m + n) bộ nhớ) hoặc thuật toán Myers O((m + n)·D) như `git diff` khi hai chuỗi gần giống nhau.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ví dụ backend: tính phí ship tối ưu, chia gói hàng (knapsack), diff văn bản, so khớp chuỗi mờ.
- Hỏi tiếp: greedy khác DP? Greedy chọn tối ưu cục bộ, chỉ đúng khi chứng minh được tính chất lựa chọn tham lam.
- **Hiểu lầm thường gặp:** memoization luôn nhanh hơn đệ quy thường. Nó chỉ giúp khi bài con chồng lấn; với merge sort (bài con không trùng), cache vô ích.
