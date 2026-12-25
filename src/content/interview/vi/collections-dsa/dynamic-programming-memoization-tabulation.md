---
title: "Làm sao nhận ra bài quy hoạch động, và memoization khác tabulation thế nào?"
level: mid
access: pro_only
order: 580
subtopic: algorithms
tier: extended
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
  wrong:
    - "Vẫn rẽ hai nhánh, nhưng nhánh thứ hai trúng cache và trả về ngay, nên cây lời gọi không còn nhân đôi."
    - "Vẫn phải tính đủ `fib(1)` tới `fib(n)`, mỗi cái một lần, nên không thể dưới n bước."
    - "Tra cache theo `n` bằng mảng hay `HashMap` là O(1), không phải duyệt qua các phần tử."
---

## Trả lời ngắn

Dùng **quy hoạch động** (DP) khi bài toán có **bài con lặp lại** và đáp án lớn **ghép từ đáp án con**. **Memoization**: đệ quy + nhớ kết quả. **Tabulation**: vòng lặp điền bảng.

```mermaid
flowchart TD
  P["Bài toán"] --> Q{"Bài con chồng lấn<br/>+ con tối ưu?"}
  Q -->|"Không"| R["Không cần DP"]
  Q -->|"Có"| M["Memoization<br/>đệ quy + cache"]
  Q -->|"Có"| T["Tabulation<br/>vòng lặp điền bảng"]
  T --> O["Giữ vài hàng<br/>giảm bộ nhớ"]
```

**3 ý phải nói:**

1. Fibonacci từ O(2ⁿ) xuống O(n).
2. Memoization tính bài con khi cần.
3. Tabulation không đệ quy, dễ giảm bộ nhớ.

## 1. Vì sao Fibonacci đệ quy chậm?

Giống hỏi đường mà mỗi người lại hỏi lại từ đầu: `fib(5)` gọi `fib(3)` hai lần, `fib(2)` ba lần. Nhớ lại kết quả đã tính thì mỗi `fib(k)` chỉ tính một lần.

```java
long fib(int n, long[] memo) {          // memoization, O(n)
    if (n <= 1) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fib(n - 1, memo) + fib(n - 2, memo);
}
```

## 2. Tabulation viết thế nào?

Tính từ bài nhỏ nhất lên, chỉ giữ hai số cuối nên bộ nhớ O(1).

```java
long a = 0, b = 1;
for (int i = 0; i < n; i++) { long t = a + b; a = b; b = t; }
return a;
```

## 3. Chọn cách nào?

| Tiêu chí | Memoization | Tabulation |
|---|---|---|
| Hướng | từ trên xuống | từ dưới lên |
| Rủi ro | tràn stack khi đệ quy sâu | phải tự xác định thứ tự |
| Giảm bộ nhớ | khó | dễ, giữ vài hàng |

## Câu hỏi nối tiếp

- **Nhận ra bài DP thế nào?** Đề hỏi "số cách", "nhỏ nhất/lớn nhất" và có bài con lặp lại.
- **Bảng quá lớn thì sao?** Chỉ giữ hai hàng gần nhất thay vì cả bảng.
- **Bẫy:** "Memoization vẫn O(2ⁿ) vì vẫn rẽ hai nhánh." Nhánh thứ hai trúng cache ngay, nên chỉ còn O(n).
