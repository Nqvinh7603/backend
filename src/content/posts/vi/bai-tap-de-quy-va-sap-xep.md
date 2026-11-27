---
title: "Thực hành thuật toán: đệ quy, sắp xếp và cách khử đệ quy"
description: "Vì sao hàm đệ quy qua test với n = 20 lại treo request với n = 50: đọc độ phức tạp bằng hệ thức truy hồi, memoization, khử đệ quy bằng ArrayDeque, chọn cách sắp xếp dựa vào tính ổn định, và bài tập duyệt code đệ quy, sắp xếp do AI viết."
date: 2026-11-17
area: dsa
level: junior
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · **4. Đệ quy và sắp xếp** · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart TD
  R[Hàm đệ quy] --> T["Hệ thức T(n)"]
  R --> S["Stack: O(độ sâu)"]
  R --> Q{Bài toán con lặp?}
  Q -->|có| M[Memoization]
  Q -->|không| D{Độ sâu theo dữ liệu?}
  D -->|có| L["Vòng lặp + ArrayDeque"]
  D -->|không| K[Giữ đệ quy]
```

- Độ phức tạp hàm đệ quy: viết hệ thức truy hồi T(n), ví dụ T(n) = T(n/2) + O(1) cho O(log n).
- Cái quyết định là số nhánh × kích thước mỗi nhánh: gọi `pow(x, n/2)` hai lần biến O(log n) thành O(n).
- Bài toán con lặp lại thì memoization: Fibonacci từ O(1,618ⁿ) xuống O(n).
- Độ sâu theo dữ liệu thì vòng lặp + `ArrayDeque`: Java không tối ưu tail call, tăng `-Xss` chỉ là chữa cháy.
- `Arrays.sort(int[])` dùng Dual-Pivot Quicksort; `Object[]`/`List.sort` dùng TimSort ổn định, nên sắp nhiều lượt vẫn giữ thứ tự cũ.

**Đọc tiếp nếu:** bạn sắp duyệt một hàm đệ quy hay một đoạn sắp xếp do AI viết, hoặc service vừa ném `StackOverflowError` trên dữ liệu thật.
:::

::::sheet
### Bảng sắp xếp cần thuộc
**Ổn định** (stable) nghĩa là phần tử có khoá bằng nhau giữ nguyên thứ tự ban đầu. Merge sort và heap sort luôn O(n log n).

| Thuật toán | Xấu nhất | Ổn định |
| --- | --- | --- |
| Merge sort | O(n log n), thêm O(n) | Có |
| Quick sort | O(n²) | Không |
| Heap sort | O(n log n), thêm O(1) | Không |

### Độ phức tạp hàm đệ quy
Viết **hệ thức truy hồi** T(n): thời gian tính theo chính nó với đầu vào nhỏ hơn. Bộ nhớ gồm cả **stack**: `sum(n)` tốn O(n).

| Hệ thức | Ví dụ | Thời gian |
| --- | --- | --- |
| T(n/2) + O(1) | lũy thừa nhanh | O(log n) |
| 2T(n/2) + O(n) | merge sort | O(n log n) |
| T(n−1) + T(n−2) | Fibonacci đệ quy thuần | O(1,618ⁿ) |

### Memoization: nhớ bài toán con
Bài toán con lặp lại thì lưu kết quả, mũ sụp xuống tuyến tính: `fib(30)` đệ quy thuần tốn 2,7 triệu lời gọi.

```java
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur; cur = next;
    }
    return prev; // O(n), O(1) bộ nhớ
}
```

### Khi nào khử đệ quy
Java **không tối ưu tail call**. Độ sâu phụ thuộc dữ liệu (cây danh mục, comment lồng nhau) thì đẩy việc vào `ArrayDeque` trên heap.

```mermaid
flowchart TD
  R["Hàm đệ quy"] --> Q{"Bài toán con lặp?"}
  Q -->|có| M["Memoization"]
  Q -->|không| D{"Độ sâu theo dữ liệu?"}
  D -->|có| L["Vòng lặp + ArrayDeque"]
  D -->|không| K["Giữ đệ quy"]
```

### Arrays.sort trong Java
Hai thuật toán khác nhau vì số nguyên thuỷ bằng nhau không phân biệt được, còn object thì có.

- `int[]`: **Dual-Pivot Quicksort**, nhanh, sắp tại chỗ
- `Object[]`, `List.sort`: **TimSort**, ổn định, thêm O(n)
- TimSort gần O(n) với dữ liệu gần như đã sắp
- Comparator không bắc cầu: TimSort có thể ném lỗi

### Ghi nhớ
- Mỗi bước đệ quy phải tiến gần điều kiện dừng.
- Gọi `pow(x, n/2)` hai lần thì mất O(log n), thành O(n).
- Memoize bằng mảng hoặc `get` rồi `put`, không `computeIfAbsent`.
- Duyệt đồ thị bằng stack vẫn cần tập `visited`.
### Điểm phỏng vấn
- Memoization khác tabulation? → Top-down đệ quy so với bottom-up vòng lặp.
- Vì sao `int[]` và `Object[]` sắp khác nhau? → Object cần ổn định nên dùng TimSort.
- Đệ quy sập StackOverflowError trên production? → Chuyển sang vòng lặp với `ArrayDeque`.
### Lỗi thường gặp
- Tăng `-Xss` để chữa `StackOverflowError`: chỉ là chữa cháy.
- Gọi đệ quy trong `HashMap.computeIfAbsent`: ném `ConcurrentModificationException`.
- `long` tràn số im lặng: `powerOfTwo(64)` trả về 0.
::::

## 1. Vấn đề thật

Hàm đệ quy `ways(n) = ways(n - 1) + ways(n - 2)` qua test với `n = 20` trong 1 ms: khoảng 22.000 lời gọi. Production gọi với `n = 50`: hơn **40 tỉ** lời gọi, request treo nhiều phút. Viết lại bằng vòng lặp: 50 bước.

## 2. Vì sao đệ quy nổ

**Ý chính:** chi phí của hàm đệ quy là số nút trong cây lời gọi; hai nhánh mỗi tầng và `n` tầng là cỡ 2ⁿ nút, phần lớn tính lại bài toán con đã tính.

```mermaid
flowchart TD
  F5["f(5)"] --> F4["f(4)"]
  F5 --> F3a["f(3)"]
  F4 --> F3b["f(3): tính lại"]
  F4 --> F2a["f(2)"]
  F3a --> F2b["f(2): tính lại"]
  F3a --> F1a["f(1)"]
```

Mỗi lời gọi còn chiếm một **stack frame** cho tới khi trả về, nên bộ nhớ là O(độ sâu) dù hàm không cấp phát gì. Cách đọc: viết **hệ thức truy hồi** T(n) (thời gian tính theo chính nó với đầu vào nhỏ hơn) rồi khớp với dạng quen thuộc.

| Hệ thức | Ví dụ | Thời gian | Độ sâu stack |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | tổng 1..n | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | lũy thừa nhanh | O(log n) | O(log n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | Fibonacci đệ quy thuần | O(φⁿ) ≈ O(1,618ⁿ) | O(n) |

## 3. Mô hình tư duy

**Ý chính:** với mỗi hàm đệ quy, hỏi ba câu: hệ thức là gì, bài toán con có lặp không, độ sâu có phụ thuộc dữ liệu không.

Với sắp xếp, câu hỏi là tính **ổn định** (stable, phần tử khoá bằng nhau giữ thứ tự ban đầu) có quan trọng không.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đệ quy thuần | dữ liệu vốn đệ quy (cây, đồ thị), chia để trị, độ sâu nhỏ và biết trước | bài tuyến tính đơn giản (tổng 1..n): viết vòng lặp |
| Memoization (top-down) | bài toán con lặp lại, chỉ cần một phần trạng thái | `n` lớn tới mức stack tràn |
| Tabulation (bottom-up) | `n` lớn, cần O(1) bộ nhớ như `fibIter` | khó xác định thứ tự tính |
| Vòng lặp + `ArrayDeque` | độ sâu theo dữ liệu: cây danh mục, comment lồng nhau | cây cân bằng sâu vài chục tầng: đệ quy dễ đọc hơn |
| `List.sort` (TimSort) | sắp object, cần stable, dữ liệu gần sắp xếp | cần sắp số nguyên thuỷ: `Arrays.sort(int[])` nhanh hơn |

## 4. Trong Java

**Ý chính:** bản đệ quy giữ cho dễ đọc; bản chạy production thường là vòng lặp, vì Java **không** tối ưu tail call.

```java
// O(n) thời gian, O(n) mảng + O(n) stack: mỗi n chỉ tính một lần
static long fibMemo(int n, long[] memo) {
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}

// O(n) thời gian, O(1) bộ nhớ, không dùng stack
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur; cur = next;
    }
    return prev;
}
```

Không memoize bằng `HashMap.computeIfAbsent` gọi đệ quy: từ Java 9 nó ném `ConcurrentModificationException` (sự cố thật ở [bài đệ quy và tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan)). Ngôn ngữ khác: Python mặc định giới hạn 1.000 tầng, có `functools.cache`. Node.js ném `RangeError: Maximum call stack size exceeded`; goroutine của Go tự nới stack nhưng vẫn có giới hạn; không ngôn ngữ nào trong số này tối ưu tail call.

::::deep[Ôn bảng hệ thức, sắp xếp, tìm kiếm và Arrays.sort]
| Hệ thức | Ví dụ | Thời gian | Độ sâu stack |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | tổng 1..n, `powLinear`, duyệt mảng bằng đệ quy | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | lũy thừa nhanh, tìm kiếm nhị phân | O(log n) | O(log n) |
| T(n) = 2T(n / 2) + O(n) | merge sort | O(n log n) | O(log n) |
| T(n) = T(n − 1) + O(n) | `reverseNaive` (tạo chuỗi mới mỗi tầng), selection sort đệ quy | O(n²) | O(n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | Fibonacci đệ quy thuần | O(φⁿ) ≈ O(1,618ⁿ) | O(n) |

Chia để trị: cái quyết định là *số nhánh* × *kích thước mỗi nhánh*, không chỉ "có chia đôi".

Merge sort và heap sort luôn O(n log n), quick sort xấu nhất O(n²).

- **Các lớp** (tốt đến tệ): O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ), O(n!).
- Có độ phức tạp **thời gian** và **không gian**; ba trường hợp tốt nhất / trung bình / xấu nhất. Big-O thường nói về xấu nhất hoặc khấu hao (amortized: chi phí trung bình qua nhiều lần chạy). Nền tảng ở bài [Thuật toán cơ bản](/posts/thuat-toan-co-ban).

| Thuật toán sắp xếp | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ thêm | Ổn định |
| --- | --- | --- | --- | --- | --- |
| Bubble sort | O(n) | O(n²) | O(n²) | O(1) | Có |
| Selection sort | O(n²) | O(n²) | O(n²) | O(1) | Không |
| Insertion sort | O(n) | O(n²) | O(n²) | O(1) | Có |
| Merge sort | O(n log n) | O(n log n) | O(n log n) | O(n) | Có |
| Quick sort | O(n log n) | O(n log n) | O(n²) | O(log n) | Không |
| Heap sort | O(n log n) | O(n log n) | O(n log n) | O(1) | Không |

:::til[Arrays.sort dùng Dual-Pivot Quicksort cho kiểu nguyên thuỷ và TimSort cho object]{level=mid}
- `Arrays.sort(int[])`: **Dual-Pivot Quicksort**, nhanh; số nguyên thuỷ không cần ổn định.
- `Arrays.sort(Object[])` và `List.sort`: **TimSort**, ổn định, O(n) với dữ liệu gần như đã sắp.
:::

| Tìm kiếm | Độ phức tạp | Điều kiện |
| --- | --- | --- |
| Tuyến tính | O(n) | Không cần gì |
| Nhị phân | O(log n) | Dữ liệu đã sắp xếp, truy cập ngẫu nhiên O(1) |
| Bảng băm (`HashMap`) | O(1) trung bình | Xấu nhất O(log n) từ Java 8 (bucket chuyển thành cây) |
| Cây cân bằng (`TreeMap`) | O(log n) | Cần thứ tự / tìm theo khoảng |
| Duyệt đồ thị BFS/DFS | O(V + E) | |
::::

::::deep[Memoization: ba cách viết Fibonacci và memoization hay tabulation]
Fibonacci đệ quy thuần tính `fib(28)` hai lần, `fib(27)` ba lần, cứ thế nhân lên (`fib(30)` tốn 2,7 triệu lời gọi). Bài toán con lặp lại thì nhớ kết quả, độ phức tạp sụp từ mũ xuống tuyến tính; đó là gốc của quy hoạch động.

| Cách viết | Thời gian | Bộ nhớ |
| --- | --- | --- |
| `fibNaive` | O(2ⁿ) | O(n) stack |
| `fibMemo` (top-down) | O(n) | O(n) mảng + O(n) stack |
| `fibIter` (bottom-up, hai biến) | O(n) | O(1), không stack |

```java
// O(2^n): mỗi lời gọi tách thành hai, các bài toán con bị tính lại rất nhiều lần
static long fibNaive(int n) {
    return n < 2 ? n : fibNaive(n - 1) + fibNaive(n - 2);
}

// fibNaive(30) = 832040 sau 2.692.537 lời gọi; fibMemo(90) = fibIter(90) = 2880067194370816120
```

Bài khó hơn (đổi tiền, dãy con tăng dài nhất, LCS, knapsack) ở [bài đồ thị và quy hoạch động](/posts/do-thi-va-quy-hoach-dong); định nghĩa `dp[...]` bằng lời trước khi viết công thức.

:::tradeoff[Memoization (top-down) hay tabulation (bottom-up)]{level=mid}
| | Memoization | Tabulation |
| --- | --- | --- |
| Cách làm | Giữ đệ quy, thêm bộ nhớ đệm | Vòng lặp từ trường hợp nhỏ lên |
| Được | Dễ viết, chỉ tính trạng thái cần | Không dùng stack, thường rút gọn được bộ nhớ |
| Mất | Stack O(độ sâu), có thể tràn khi n lớn | Tự xác định thứ tự tính, có thể tính cả trạng thái không cần |

Phỏng vấn: viết memoization cho đúng trước, rồi đề xuất tabulation khi n lớn.
:::

:::pitfall[Gọi đệ quy bên trong HashMap.computeIfAbsent ném ConcurrentModificationException]{level=senior}
`cache.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` là sai: hàm mapping sửa chính map đó, điều Javadoc cấm.

- `HashMap` (từ Java 9) phát hiện và ném `ConcurrentModificationException`. Mình chạy thử `fib(30)` trên JDK 21: ném ngay.
- `ConcurrentHashMap` còn tệ hơn: có thể treo vĩnh viễn hoặc ném `IllegalStateException`.

Dùng `get` rồi `put` tách rời, hoặc dùng mảng như `fibMemo`.
:::
::::

::::deep[Khử đệ quy bằng stack tường minh]
Độ sâu phụ thuộc dữ liệu thì đẩy "việc còn phải làm" vào `ArrayDeque` trên heap. Cây danh mục, comment lồng nhau, đồ thị phụ thuộc có độ sâu tuỳ ý: cây suy biến sâu 100.000 tầng làm bản đệ quy ném `StackOverflowError`, bản vòng lặp vẫn chạy.

| Đệ quy | Vòng lặp + stack |
| --- | --- |
| Mỗi lời gọi đệ quy | Một lần `push`; thân hàm là phần xử lý sau `pop` |
| Kết quả hậu tố (con xong mới tới cha) | Đẩy thêm đánh dấu "đã thăm con", hoặc dùng hai stack |
| Duyệt đồ thị | Thêm tập `visited`, không thì chu trình lặp vô tận |

```java
record Category(String name, List<Category> children) {
    Category(String name) { this(name, new ArrayList<>()); }
}

// Đệ quy: gọn, nhưng độ sâu stack = độ sâu của cây
static int countRecursive(Category c) {
    int total = 1;
    for (Category child : c.children()) total += countRecursive(child);
    return total;
}

// Vòng lặp + stack tường minh: stack nằm trên heap, không bị giới hạn bởi -Xss
static int countIterative(Category root) {
    Deque<Category> stack = new ArrayDeque<>();
    stack.push(root);
    int total = 0;
    while (!stack.isEmpty()) {
        Category c = stack.pop();
        total++;
        for (Category child : c.children()) stack.push(child);
    }
    return total;
}

// Cây suy biến thành một đường thẳng sâu 100.000 tầng:
// countIterative(root) -> 100001; countRecursive(root) -> StackOverflowError
```

:::pitfall[Đệ quy sâu ném StackOverflowError và Java không tối ưu tail call]{level=mid}
Mỗi lời gọi chiếm một **stack frame** (tham số và biến cục bộ). Stack mặc định cỡ 512 KB–1 MB mỗi thread, nên vài chục nghìn tầng (`sum(100_000)`) là ném `StackOverflowError`. Java **không** tối ưu đệ quy đuôi (tail call: lời gọi đệ quy là việc cuối cùng của hàm), nên viết dạng đó cũng không cứu được.
:::

:::pitfall[long tràn số một cách im lặng]{level=junior}
`powerOfTwo(64)` cho ra 0, không báo lỗi. Dùng `Math.multiplyExact` để phát hiện, hoặc `BigInteger` khi cần số lớn.
:::

:::tradeoff[Đệ quy hay vòng lặp]{level=mid}
Bài toán tuyến tính đơn giản trên dữ liệu thật (tổng 1..n, tổng số chẵn, kiểm tra đối xứng) nên viết bằng vòng lặp. Đệ quy đáng dùng khi cấu trúc dữ liệu vốn đệ quy (cây, đồ thị) hoặc chia để trị (merge sort, lũy thừa nhanh).
:::
::::

## 5. Làm việc với AI

**Ý chính:** AI viết đệ quy gọn và đúng trên test nhỏ; nó hiếm khi tự đếm số lời gọi hay độ sâu với dữ liệu thật, nên đó là phần bạn tự kiểm.

**Giao cho AI:** viết hệ thức truy hồi cho một hàm, chuyển đệ quy sang vòng lặp với `ArrayDeque`, sinh dữ liệu suy biến (cây một nhánh sâu 100.000 tầng, mảng đã sắp, mảng ngược).

**Tự kiểm trong code AI viết:**

- [ ] Mỗi nhánh đệ quy tiến gần điều kiện dừng; có test cho `n = 0`, `n` âm, input rỗng.
- [ ] Không gọi cùng một lời gọi con hai lần (`pow(x, n/2) * pow(x, n/2)`); lưu vào biến.
- [ ] Độ sâu phụ thuộc dữ liệu người dùng thì đã có bản vòng lặp hoặc giới hạn độ sâu.
- [ ] Phép nhân, cộng trên `long` có thể tràn thì dùng `Math.multiplyExact` hoặc `BigInteger`.
- [ ] Memo dùng mảng hoặc `get` rồi `put`, không đệ quy trong `computeIfAbsent`.
- [ ] Code sắp xếp nhiều lượt dựa vào tính ổn định thì có comment nói rõ, và đang dùng sort ổn định.

**Prompt mẫu:**

```text
Đây là hàm đệ quy (code bên dưới). Dữ liệu thật: cây sâu tới 50.000 tầng, n tới 10^6.
1. Viết hệ thức T(n), suy ra thời gian và độ sâu stack.
2. Chỉ ra lời gọi con nào bị tính lại, phép tính nào có thể tràn long.
3. Viết bản vòng lặp với ArrayDeque, kèm test so kết quả hai bản trên 1.000 cây ngẫu nhiên
   và một test cây một nhánh sâu 100.000 tầng.
Chưa sửa code cho tới khi tôi đồng ý với phân tích ở bước 1 và 2.
```

## 6. Bài tập thời AI

**Ý chính:** luyện ba việc: đọc hệ thức để bắt lỗi "nhanh" mà không nhanh, chọn cách sắp xếp theo tính ổn định, đọc một `StackOverflowError` trên production.

### Bài 1: Duyệt hàm lũy thừa nhanh AI viết

AI viết hàm dưới, mô tả "lũy thừa nhanh O(log n), đã test `pow(2, 10) == 1024` và `pow(3, 13) == 1594323`". Cả hai test xanh. Tìm hai lỗi, nêu test chứng minh, rồi sửa.

```java
static long pow(long x, int n) {
    if (n == 0) return 1;
    if (n % 2 == 0) return pow(x, n / 2) * pow(x, n / 2);
    return x * pow(x, n / 2) * pow(x, n / 2);
}
```

::::deep[Lời giải Bài 1]
- **Không phải O(log n):** mỗi tầng gọi `pow(x, n / 2)` hai lần, hệ thức là T(n) = 2T(n/2) + O(1), tức O(n). Test: đếm lời gọi với `n = 1024`: bản này 4.095 lời gọi, bản đúng 12.
- **Tràn số im lặng:** `pow(10, 19)` vượt `Long.MAX_VALUE` (khoảng 9,22·10¹⁸) và trả một số sai, không báo lỗi. Test: `assertThrows(ArithmeticException.class, () -> pow(10, 19))`.
- Thêm: `n` âm cho kết quả sai thay vì báo lỗi.
- Sửa: lưu `half` vào biến, nhân bằng `Math.multiplyExact`, kiểm `n < 0`; đúng như hàm `pow` trong lời giải bài luyện 1 bên dưới.
::::

### Bài 2: Chọn cách sắp danh sách đơn hàng

Màn quản lý cần đơn sắp theo trạng thái, cùng trạng thái thì mới nhất trước. AI đưa hai phương án:

```java
// (A) hai lượt
orders.sort(comparing(Order::createdAt).reversed());
orders.sort(comparing(Order::status));
// (B) một comparator
orders.sort(comparing(Order::status)
        .thenComparing(Order::createdAt, reverseOrder()));
```

Cả hai đều cho kết quả đúng hôm nay. Chọn một, nêu lý do và điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
- (A) đúng chỉ vì `List.sort` là TimSort **ổn định**: lượt hai giữ thứ tự ngày của lượt một trong cùng trạng thái. Ý định nằm rải ở hai dòng, và không ai thấy nó phụ thuộc tính ổn định.
- Chọn (B): một lượt, ý định ở một chỗ, đúng với mọi thuật toán sắp xếp.
- (A) hỏng khi logic được chuyển sang chỗ không ổn định: Go `sort.Slice` (không đảm bảo ổn định), hay SQL `ORDER BY status` không kèm `created_at` (database không hứa thứ tự cho hàng bằng nhau).
- (A) hợp lý khi người dùng bấm tiêu đề cột lần lượt trên UI: mỗi lần bấm sắp thêm một lượt ổn định, đúng kiểu "sắp nhiều cột". Comparator sai hợp đồng (không bắc cầu) là chuyện khác, ở [bài merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2).
::::

### Bài 3: Đọc một sự cố

Trang chi tiết bài viết trả 500 cho đúng một bài. Log: `java.lang.StackOverflowError` cùng 1.024 dòng `at CommentRenderer.render(CommentRenderer.java:42)` (JVM mặc định chỉ in 1.024 frame). Bài này có một chuỗi trả lời lồng nhau sâu 12.000 tầng do bot tự trả lời chính nó. Một người đề xuất thêm `-Xss16m`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: `render` đệ quy theo độ sâu comment, mà độ sâu do người dùng (ở đây là bot) quyết định. 12.000 tầng vượt stack mặc định.
- `-Xss16m` chỉ dời giới hạn: áp cho mọi thread (vài trăm thread Tomcat, mỗi thread dành 16 MB bộ nhớ ảo), và bot tạo 200.000 tầng là hỏng lại.
- 15 phút: ẩn chuỗi của bot hoặc giới hạn độ sâu render (quá 50 tầng thì hiện "xem tiếp"), chặn tài khoản bot.
- Sửa gốc: render bằng vòng lặp với `ArrayDeque` (cần thứ tự cha trước con, đẩy con theo thứ tự ngược). Giới hạn độ sâu lồng khi ghi comment (nhiều diễn đàn dừng ở vài tầng rồi làm phẳng); thêm test cây một nhánh sâu 100.000 tầng.
::::

::::deep[Bài luyện 1: sáu bài đệ quy cơ bản, lời giải]
**Đề:** Dùng đệ quy để:

- (a) tính 2ⁿ;
- (b) tính xⁿ;
- (c) tính tổng 1 + 2 + ... + n;
- (d) tính tổng các số chẵn trong một mảng số nguyên;
- (e) kiểm tra mảng có đối xứng không;
- (f) đảo ngược một chuỗi.

Công thức chung: **điều kiện dừng** + **bước thu nhỏ bài toán** về chính nó với đầu vào nhỏ hơn.

- (b) Lũy thừa nhanh O(log n) thay vì O(n); (c) thực tế dùng n(n+1)/2; (f) bản cộng chuỗi O(n²), bản hai con trỏ O(n).

```java
public final class RecursionDrills {

    // (a) 2^n = 2 * 2^(n-1); dừng khi n = 0. Dùng phép dịch bit cũng được: 1L << n (n < 63)
    static long powerOfTwo(int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        return n == 0 ? 1 : 2 * powerOfTwo(n - 1);
    }

    // (b) Cách thẳng: x^n = x * x^(n-1) -> O(n) lời gọi, sâu n tầng
    static long powLinear(long x, int n) {
        return n == 0 ? 1 : x * powLinear(x, n - 1);
    }

    // (b) Cách tốt hơn: lũy thừa nhanh, x^n = (x^(n/2))^2 [* x nếu n lẻ] -> O(log n)
    static long pow(long x, int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        if (n == 0) return 1;
        long half = pow(x, n / 2);
        long sq = Math.multiplyExact(half, half);              // ném ArithmeticException nếu tràn
        return (n % 2 == 0) ? sq : Math.multiplyExact(sq, x);
    }

    // (c) S(n) = n + S(n-1); dừng khi n = 0. (Thực tế dùng công thức n(n+1)/2 — O(1))
    static long sum(int n) {
        return n <= 0 ? 0 : n + sum(n - 1);
    }

    // (d) Tổng số chẵn từ vị trí i đến cuối mảng
    static long sumEven(int[] a, int i) {
        if (i == a.length) return 0;
        int self = (a[i] % 2 == 0) ? a[i] : 0;                // a[i] % 2 == 0 đúng cả với số âm
        return self + sumEven(a, i + 1);
    }

    // (e) Đối xứng nếu hai đầu bằng nhau và phần giữa cũng đối xứng
    static boolean isSymmetric(int[] a, int left, int right) {
        if (left >= right) return true;
        return a[left] == a[right] && isSymmetric(a, left + 1, right - 1);
    }

    // (f) reverse(s) = reverse(s[1..]) + s[0] — dễ đọc nhưng O(n^2) vì tạo chuỗi mới mỗi tầng
    static String reverseNaive(String s) {
        return s.length() <= 1 ? s : reverseNaive(s.substring(1)) + s.charAt(0);
    }

    // (f) Phiên bản O(n): đảo trên mảng char bằng hai con trỏ
    static String reverse(String s) {
        char[] c = s.toCharArray();
        swap(c, 0, c.length - 1);
        return new String(c);
    }
    private static void swap(char[] c, int l, int r) {
        if (l >= r) return;
        char t = c[l]; c[l] = c[r]; c[r] = t;
        swap(c, l + 1, r - 1);
    }

    public static void main(String[] args) {
        System.out.println(powerOfTwo(10));                                 // 1024
        System.out.println(pow(3, 13));                                     // 1594323
        System.out.println(sum(100));                                       // 5050
        System.out.println(sumEven(new int[]{1, 2, 3, 4, -6}, 0));          // 0
        System.out.println(isSymmetric(new int[]{1, 2, 3, 2, 1}, 0, 4));    // true
        System.out.println(reverse("backend"));                             // dnekcab
    }
}
```
::::

::::deep[Bài luyện 2: sắp xếp xen kẽ lớn nhất, nhỏ nhất, lời giải]
**Đề:** Cho n số nguyên đôi một khác nhau (n ≤ 1000). In ra theo thứ tự: lớn nhất, nhỏ nhất, lớn nhì, nhỏ nhì, ... Ví dụ `[9, 7, 12, 8, 6, 5]` → `12 5 9 6 8 7`.

**Hướng giải:** sắp xếp tăng dần, rồi dùng hai con trỏ (two pointers) ở hai đầu, lần lượt lấy phải rồi trái cho đến khi gặp nhau. O(n log n) thời gian do sắp xếp, O(n) bộ nhớ.

Hai bẫy hay gặp. Một: gọi `sort(a)` mà không định nghĩa (phải là `Arrays.sort(a)`). Hai: quên in xuống dòng cuối khi n chẵn, làm dính kết quả các test liền nhau trên hệ thống chấm nhiều bộ test.

```java
import java.io.*;
import java.util.*;

public class MaxMinOrder {

    static int[] arrange(int[] input) {
        int[] a = input.clone();          // không sửa mảng của người gọi
        Arrays.sort(a);
        int[] out = new int[a.length];
        int lo = 0, hi = a.length - 1, k = 0;
        while (lo <= hi) {
            out[k++] = a[hi--];
            if (lo <= hi) out[k++] = a[lo++];
        }
        return out;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StreamTokenizer st = new StreamTokenizer(in);   // nhanh hơn Scanner khi input lớn
        st.nextToken();
        int n = (int) st.nval;
        int[] a = new int[n];
        for (int i = 0; i < n; i++) { st.nextToken(); a[i] = (int) st.nval; }

        StringJoiner sj = new StringJoiner(" ");
        for (int v : arrange(a)) sj.add(String.valueOf(v));
        System.out.println(sj);
    }
}
```
::::

## Ghi nhớ

- [ ] Viết được T(n) cho lũy thừa nhanh, merge sort, Fibonacci thuần; suy ra thời gian và độ sâu stack.
- [ ] Gọi `pow(x, n/2)` hai lần là mất lợi thế O(log n).
- [ ] Bài toán con lặp: memoization trước, tabulation khi n lớn; không memoize bằng `computeIfAbsent`.
- [ ] Độ sâu theo dữ liệu: vòng lặp + `ArrayDeque`, có chu trình thì thêm `visited`; không chữa bằng `-Xss`.
- [ ] `Arrays.sort`: `int[]` dùng Dual-Pivot Quicksort, `Object[]` dùng TimSort ổn định; một comparator đầy đủ an toàn hơn sắp nhiều lượt.
- [ ] `long` tràn im lặng: `Math.multiplyExact` hoặc `BigInteger`.
- [ ] Hỏi AI hệ thức T(n) và độ sâu tối đa trước khi nhận một hàm đệ quy chạy trên dữ liệu người dùng.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| base case | /beɪs keɪs/ | điều kiện dừng của đệ quy | "Every recursive function needs a base case, or it never stops." |
| stack overflow | /stæk ˈoʊvərfloʊ/ | tràn stack | "Deep recursion on a long list caused a stack overflow in production." |
| tail call | /teɪl kɔːl/ | lời gọi đuôi | "The JVM doesn't optimise tail calls, so I convert deep recursion into a loop." |
| two pointers | /tuː ˈpɔɪntərz/ | kỹ thuật hai con trỏ | "After sorting, I walk two pointers inward from both ends." |
| recurrence relation | /rɪˈkɜːr.əns rɪˈleɪ.ʃən/ | hệ thức truy hồi | "The recurrence T(n) = T(n/2) + O(1) gives logarithmic time." |
| memoization | /ˌmem.ə.waɪˈzeɪ.ʃən/ | ghi nhớ kết quả bài toán con | "Memoization turns the exponential Fibonacci into a linear one." |
| stable sort | /ˈsteɪ.bəl sɔːrt/ | sắp xếp ổn định | "TimSort is a stable sort, so equal elements keep their original order." |
| divide and conquer | /dɪˈvaɪd ənd ˈkɑːŋ.kər/ | chia để trị | "Merge sort is a classic divide-and-conquer algorithm." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi | "Each recursive call adds a frame to the call stack." |

