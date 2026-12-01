---
title: "Làm sao nhận ra bài quy hoạch động, và memoization khác tabulation thế nào?"
level: mid
access: pro
order: 580
subtopic: algorithms
tags: [dynamic-programming, recursion]
posts: [do-thi-va-quy-hoach-dong, bai-tap-de-quy-va-sap-xep, de-quy-va-tim-kiem-nhi-phan]
related: [recursion-base-case-stack-overflow, big-o-complexity]
quiz:
  question: "Fibonacci đệ quy thuần `fib(n-1) + fib(n-2)` chạy O(2ⁿ). Thêm cache theo `n` (memoization) thì thành bao nhiêu?"
  options:
    - "O(n), vì mỗi `fib(k)` chỉ được tính một lần rồi dùng lại"
    - "Vẫn O(2ⁿ), vì mỗi lời gọi vẫn rẽ ra hai nhánh đệ quy"
    - "O(log n), vì cache chia đôi số lời gọi ở mỗi tầng"
    - "O(n²), vì mỗi lần tra cache phải duyệt qua O(n) phần tử"
  answer: 0
  why: "Memoization biến bài con chồng lấn thành tra cache O(1), nên chỉ còn n bài con khác nhau. Đệ quy vẫn gọi hai nhánh, nhưng nhánh thứ hai trúng cache ngay."
---

## Trả lời ngắn

Bài là **quy hoạch động** (DP) khi có **bài toán con chồng lấn** và **cấu trúc con tối ưu**. **Memoization** là top-down (đệ quy + cache), **tabulation** là bottom-up (điền bảng, không đệ quy).

```mermaid
flowchart TD
  P["Bài toán"] --> Q{"Bài con chồng lấn<br/>+ con tối ưu?"}
  Q -->|"Không"| R["Không cần DP"]
  Q -->|"Có"| M["Memoization<br/>đệ quy + cache"]
  Q -->|"Có"| T["Tabulation<br/>vòng lặp điền bảng"]
  T --> O["Giữ vài hàng<br/>giảm bộ nhớ"]
```

**3 ý phải nói:**

1. DP = **bài con chồng lấn** + **cấu trúc con tối ưu**; ví dụ Fibonacci từ **O(2ⁿ)** xuống **O(n)**.
2. **Memoization**: giữ đệ quy, cache theo tham số; **tabulation**: điền bảng từ bài con nhỏ nhất, không đệ quy.
3. Tabulation dễ **giảm bộ nhớ** xuống vài hàng; bảng quá lớn thì giữ **hai hàng** hoặc dùng **Hirschberg/Myers**.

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

## Câu hỏi nối tiếp

- **Backend dùng DP ở đâu?** Phí ship tối ưu, chia gói hàng (knapsack), diff văn bản, so khớp chuỗi mờ.
- **Greedy khác DP?** Greedy chọn tối ưu cục bộ, chỉ đúng khi chứng minh được tính chất lựa chọn tham lam.
- **Vì sao lũy thừa nhanh không cần memo?** T(n) = T(n/2) + O(1) = O(log n): mỗi bước chỉ gọi **một** bài con, không chồng lấn.
- **Bẫy:** "Memoization luôn nhanh hơn đệ quy thường." Chỉ khi bài con chồng lấn; với merge sort (bài con không trùng), cache vô ích.
