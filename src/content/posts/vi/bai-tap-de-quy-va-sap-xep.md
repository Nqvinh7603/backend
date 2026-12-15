---
title: "Thực hành thuật toán: đệ quy, sắp xếp và cách khử đệ quy"
description: "Vì sao hàm đệ quy qua test với n = 20 lại treo request với n = 50: đọc độ phức tạp bằng hệ thức truy hồi, memoization, khử đệ quy bằng ArrayDeque, chọn cách sắp xếp dựa vào tính ổn định, và bài tập duyệt code đệ quy, sắp xếp do AI viết."
date: 2026-11-17
area: dsa
level: junior
access: pro
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · **4. Đệ quy và sắp xếp** · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart TD
  R["Hàm đệ quy"] --> Q{"Bài toán con lặp?"}
  Q -->|có| M["Memoization"]
  Q -->|không| D{"Độ sâu theo dữ liệu?"}
  D -->|có| L["Vòng lặp + ArrayDeque"]
  D -->|không| K["Giữ đệ quy"]
```

- Độ phức tạp hàm đệ quy: viết **hệ thức truy hồi** T(n), ví dụ T(n) = T(n/2) + O(1) cho O(log n).
- Cái quyết định là số nhánh × kích thước mỗi nhánh: gọi `pow(x, n/2)` hai lần biến O(log n) thành O(n).
- Bài toán con lặp lại thì **memoization**: Fibonacci từ O(1,618ⁿ) xuống O(n).
- Độ sâu theo dữ liệu thì vòng lặp + `ArrayDeque`: Java không tối ưu tail call, tăng `-Xss` chỉ là chữa cháy.
- `List.sort` dùng TimSort **ổn định**; một comparator đầy đủ an toàn hơn sắp nhiều lượt.

**Đọc tiếp nếu:** bạn sắp duyệt hàm đệ quy hay đoạn sắp xếp AI viết, hoặc service vừa ném `StackOverflowError` trên dữ liệu thật.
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
Hai thuật toán khác nhau vì hai giá trị primitive bằng nhau thì không phân biệt được, còn hai object bằng nhau thì có.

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

## 1. Vấn đề

Hàm `ways(n) = ways(n - 1) + ways(n - 2)` qua test với `n = 20` trong 1 ms, khoảng 22.000 lời gọi. Production gọi với `n = 50`: hơn **40 tỉ** lời gọi, request treo nhiều phút. Bản vòng lặp: 50 bước.

## 2. Ý chính

Chi phí hàm đệ quy là **số nút trong cây lời gọi**. Mỗi lời gọi còn giữ một **stack frame** tới khi trả về, nên bộ nhớ là O(độ sâu). Với mỗi hàm đệ quy, hỏi ba câu: hệ thức là gì, bài toán con có lặp không, độ sâu có phụ thuộc dữ liệu không.

| Hệ thức | Ví dụ | Thời gian | Độ sâu stack |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | tổng 1..n | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | lũy thừa nhanh | O(log n) | O(log n) |
| T(n) = 2T(n / 2) + O(n) | merge sort | O(n log n) | O(log n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | Fibonacci thuần | O(1,618ⁿ) | O(n) |

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đệ quy thuần | cây, chia để trị, độ sâu nhỏ và biết trước | bài tuyến tính đơn giản |
| Memoization | bài toán con lặp lại | `n` lớn tới mức tràn stack |
| Vòng lặp + `ArrayDeque` | độ sâu theo dữ liệu: cây danh mục, comment lồng nhau | cây cân bằng vài chục tầng |
| `List.sort` (TimSort) | sắp object, cần **ổn định** (khoá bằng nhau giữ thứ tự cũ) | kiểu primitive: `Arrays.sort(int[])` nhanh hơn |

## 3. Trong Java

```java
static long fibMemo(int n, long[] memo) {     // O(n), mỗi n tính một lần
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}

static int count(Category root) {             // không giới hạn bởi -Xss
    Deque<Category> stack = new ArrayDeque<>(List.of(root));
    int total = 0;
    while (!stack.isEmpty()) {
        Category c = stack.pop();
        total++;
        c.children().forEach(stack::push);
    }
    return total;                             // cây sâu 100.000 tầng vẫn chạy
}
```

Không memoize bằng `HashMap.computeIfAbsent` gọi đệ quy: nó ném `ConcurrentModificationException`. Ngôn ngữ khác: Python mặc định giới hạn 1.000 tầng; Node.js ném `RangeError: Maximum call stack size exceeded`.

## 4. Làm việc với AI

**Giao cho AI:** viết hệ thức T(n), chuyển đệ quy sang vòng lặp, sinh dữ liệu suy biến (cây một nhánh sâu 100.000 tầng, mảng đã sắp).

**Tự kiểm trong code AI viết:**

- [ ] Có test cho `n = 0`, `n` âm, input rỗng.
- [ ] Không gọi cùng một lời gọi con hai lần; lưu vào biến.
- [ ] Độ sâu phụ thuộc dữ liệu người dùng thì có bản vòng lặp hoặc giới hạn độ sâu.
- [ ] Phép nhân trên `long` có thể tràn thì dùng `Math.multiplyExact` hoặc `BigInteger`.

## 5. Bài tập

### Bài 1: Duyệt hàm lũy thừa nhanh

AI ghi "lũy thừa nhanh O(log n), đã test `pow(2, 10) == 1024`". Test xanh. Tìm hai lỗi, nêu test chứng minh, sửa.

```java
static long pow(long x, int n) {
    if (n == 0) return 1;
    if (n % 2 == 0) return pow(x, n / 2) * pow(x, n / 2);
    return x * pow(x, n / 2) * pow(x, n / 2);
}
```

::::deep[Lời giải Bài 1]
- **Không phải O(log n):** mỗi tầng gọi `pow(x, n / 2)` hai lần, T(n) = 2T(n/2) + O(1), tức O(n). Đếm lời gọi với `n = 1024`: 4.095, bản đúng 12.
- **Tràn số im lặng:** `pow(10, 19)` vượt `Long.MAX_VALUE` và trả số sai. Test: `assertThrows(ArithmeticException.class, () -> pow(10, 19))`.
- `n` âm cho kết quả sai thay vì báo lỗi.

```java
static long pow(long x, int n) {
    if (n < 0) throw new IllegalArgumentException("n < 0");
    if (n == 0) return 1;
    long half = pow(x, n / 2);
    long sq = Math.multiplyExact(half, half);
    return n % 2 == 0 ? sq : Math.multiplyExact(sq, x);
}
```
::::

### Bài 2: Chọn cách sắp danh sách đơn hàng

Cần đơn sắp theo trạng thái, cùng trạng thái thì mới nhất trước. AI đưa hai phương án, hôm nay cả hai đều đúng. Chọn một, nêu lý do và điều kiện làm lựa chọn đổi.

```java
// (A) hai lượt
orders.sort(comparing(Order::createdAt).reversed());
orders.sort(comparing(Order::status));
// (B) một comparator
orders.sort(comparing(Order::status).thenComparing(Order::createdAt, reverseOrder()));
```

::::deep[Lời giải Bài 2]
- (A) đúng chỉ vì TimSort **ổn định**. Ý định rải ở hai dòng, không ai thấy nó phụ thuộc tính ổn định.
- Chọn (B): một lượt, ý định ở một chỗ, đúng với mọi thuật toán.
- (A) hỏng khi logic chuyển sang chỗ không ổn định: Go `sort.Slice`, hay SQL `ORDER BY status` không kèm `created_at`.
- (A) hợp lý khi người dùng bấm lần lượt từng cột trên UI.
::::

### Bài 3: Đọc một sự cố

Trang bài viết trả 500 cho đúng một bài. Log: `StackOverflowError` với 1.024 dòng `at CommentRenderer.render(CommentRenderer.java:42)`. Bài có chuỗi trả lời sâu 12.000 tầng do bot tự trả lời chính nó. Có người đề xuất `-Xss16m`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- `render` đệ quy theo độ sâu comment, mà độ sâu do người dùng quyết định.
- `-Xss16m` chỉ dời giới hạn: áp cho mọi thread, và bot tạo 200.000 tầng là hỏng lại.
- 15 phút: giới hạn độ sâu render (quá 50 tầng hiện "xem tiếp"), chặn tài khoản bot.
- Sửa gốc: render bằng vòng lặp với `ArrayDeque`; giới hạn độ sâu khi ghi comment; test cây một nhánh sâu 100.000 tầng.
::::

## Tóm tắt

- Viết T(n) trước, rồi mới nói độ phức tạp và độ sâu stack.
- Gọi `pow(x, n/2)` hai lần là mất lợi thế O(log n).
- Bài toán con lặp: memoization; `n` lớn: vòng lặp.
- Độ sâu theo dữ liệu: vòng lặp + `ArrayDeque`, không chữa bằng `-Xss`.
- `long` tràn im lặng: `Math.multiplyExact` hoặc `BigInteger`.

Đọc thêm: [Đệ quy và tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan).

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
