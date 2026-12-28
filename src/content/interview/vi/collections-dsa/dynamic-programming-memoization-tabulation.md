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

Dùng quy hoạch động (DP) khi bài con lặp lại và đáp án lớn ghép được từ đáp án con. Memoization là đệ quy có nhớ kết quả, tabulation là vòng lặp điền bảng.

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

## 1. `fib(5)` đệ quy thuần tính lại `fib(2)` ba lần

Vẽ cây gọi hàm của `fib(5)` sẽ đếm được 15 lần gọi, dù chỉ có sáu giá trị khác nhau từ `fib(0)` tới `fib(5)`. `fib(3)` bị tính hai lần, `fib(2)` ba lần, và phần tính lại tăng theo cấp số nhân.

Memoization lưu mỗi kết quả vào mảng `memo`. Lần sau cần `fib(3)` thì đọc mảng, nên cả bài còn O(n).

```java
long fib(int n, long[] memo) {          // memoization, O(n)
    if (n <= 1) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fib(n - 1, memo) + fib(n - 2, memo);
}
```

## 2. Tabulation chỉ cần giữ hai số cuối

`fib(n)` chỉ dùng hai giá trị ngay trước nó, nên đi từ dưới lên thì bộ nhớ chỉ còn O(1).

```java
long a = 0, b = 1;
for (int i = 0; i < n; i++) { long t = a + b; a = b; b = t; }
return a;
```

Khi n lớn nên chọn cách này, vì memoization đệ quy sâu n tầng và có thể gặp `StackOverflowError`. Memoization tiện hơn khi khó xác định thứ tự điền bảng.

## 3. Bài đổi tiền có đủ hai dấu hiệu của DP

Đề hỏi ít nhất bao nhiêu đồng xu để được 11, với các xu 1, 2 và 5. Chọn một xu 5 thì còn lại bài toán y hệt cho 6, nên đáp án lớn ghép từ đáp án nhỏ. Số 6 cũng xuất hiện lại khi đi đường khác, nên bài con lặp lại. Đề hỏi "ít nhất" hay "bao nhiêu cách" thì nên kiểm hai điều đó.

## Câu hỏi nối tiếp

- **Bài con không lặp lại thì sao?** Chia để trị là đủ, như merge sort; cache không giúp gì.
- **Bảng quá lớn thì sao?** Nếu mỗi hàng chỉ phụ thuộc hàng trước, giữ hai hàng gần nhất.
- **Bẫy:** Thấy code vẫn gọi đệ quy hai nhánh rồi kết luận memoization còn O(2ⁿ) là sai. Nhánh thứ hai đọc cache rồi trả về ngay.
