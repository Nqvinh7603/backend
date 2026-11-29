---
title: "Làm sao nhận ra bài quy hoạch động, và memoization khác tabulation thế nào?"
level: mid
access: pro
order: 580
subtopic: algorithms
tags: [dynamic-programming, recursion]
posts: [do-thi-va-quy-hoach-dong, bai-tap-de-quy-va-sap-xep, de-quy-va-tim-kiem-nhi-phan]
related: [recursion-base-case-stack-overflow, big-o-complexity]
---

## Trả lời ngắn

Một bài là **quy hoạch động** (dynamic programming, DP) khi có hai tính chất: **bài toán con chồng lấn** (cùng bài con bị tính lại nhiều lần) và **cấu trúc con tối ưu** (lời giải tốt nhất ghép từ lời giải tốt nhất của bài con). **Memoization là top-down**: giữ đệ quy, cache kết quả theo tham số. **Tabulation là bottom-up**: điền bảng từ bài con nhỏ nhất, không đệ quy, dễ tối ưu bộ nhớ.

## 1. Nhận ra bài DP thế nào?

- **Dấu hiệu đề**: "đếm số cách", "min/max chi phí", "có đạt được không" trên dãy, chuỗi, lưới.
- **Hai tính chất**: bài con chồng lấn + cấu trúc con tối ưu.
- **Quy trình**: định nghĩa trạng thái (`dp[i][j]` nghĩa là gì) → công thức chuyển → base case → thứ tự tính → tối ưu bộ nhớ.

## 2. Fibonacci đi từ O(2ⁿ) xuống O(n) thế nào?

Đệ quy thuần: T(n) = T(n−1) + T(n−2) + O(1), tăng như φⁿ ≈ 1,618ⁿ; fib(50) cần hàng chục tỷ lời gọi.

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

## 3. Memoization khác tabulation ra sao?

| Tiêu chí | Memoization | Tabulation |
|---|---|---|
| Hướng | top-down | bottom-up |
| Tính bài con | chỉ những cái cần | tất cả |
| Rủi ro | tràn stack khi đệ quy sâu | phải tự xác định thứ tự |
| Tối ưu bộ nhớ | khó | dễ (giữ vài hàng cuối) |

## 4. Hai chuỗi 100.000 ký tự thì sao?

LCS/edit distance dùng bảng m × n = 10¹⁰ ô: hàng chục GB, không khả thi.
- **Chỉ cần giá trị**: giữ hai hàng, O(min(m, n)) bộ nhớ.
- **Cần cả đường đi** (diff): Hirschberg (chia để trị, O(m + n) bộ nhớ), hoặc Myers O((m + n)·D) như `git diff` khi hai chuỗi gần giống nhau.

## Tóm tắt

- DP = bài con chồng lấn + cấu trúc con tối ưu.
- Memoization: đệ quy + cache. Tabulation: vòng lặp điền bảng.
- Tabulation dễ giảm bộ nhớ xuống vài hàng.
- Bảng quá lớn: giữ hai hàng, hoặc Hirschberg/Myers.

## Câu hỏi nối tiếp

- **Backend dùng DP ở đâu?** Phí ship tối ưu, chia gói hàng (knapsack), diff văn bản, so khớp chuỗi mờ.
- **Greedy khác DP?** Greedy chọn tối ưu cục bộ, chỉ đúng khi chứng minh được tính chất lựa chọn tham lam.
- **Vì sao lũy thừa nhanh không cần memo?** T(n) = T(n/2) + O(1) = O(log n): mỗi bước chỉ gọi **một** bài con, không chồng lấn.
- **Bẫy:** "Memoization luôn nhanh hơn đệ quy thường." Chỉ khi bài con chồng lấn; với merge sort (bài con không trùng), cache vô ích.
