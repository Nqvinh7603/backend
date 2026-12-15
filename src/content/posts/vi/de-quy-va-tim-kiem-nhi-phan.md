---
title: "Đệ quy, tìm kiếm nhị phân và các thuật toán thông dụng"
description: "Đệ quy và call stack trong JVM, memoization, tìm kiếm tuyến tính và nhị phân cùng các bug kinh điển, số nguyên tố, Fibonacci, palindrome, kèm các bài tập đệ quy có lời giải."
date: 2026-11-17
area: dsa
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [recursion, memoization, binary-search, stack-overflow-error, fibonacci, integer-overflow]
---

> Cụm bài **Thuật toán cơ bản**: [1. Big-O và sắp xếp O(n²)](/posts/thuat-toan-co-ban) · **2. Đệ quy và tìm kiếm nhị phân** · [3. Merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2)

:::summary
```mermaid
flowchart TD
  S["lo = 0, hi = n"] --> C{"lo < hi?"}
  C -- "không" --> D["trả lo: vị trí đầu tiên a[i] >= key"]
  C -- "có" --> M["mid = lo + (hi - lo) / 2"]
  M --> Q{"a[mid] < key?"}
  Q -- "có" --> L["lo = mid + 1"] --> C
  Q -- "không" --> H["hi = mid"] --> C
```

- Đệ quy cần **base case** và mỗi lời gọi phải tiến gần base case; thiếu một là chạy mãi.
- Độ sâu `d` tốn O(d) stack; Java không có tail-call optimization, vài chục nghìn tầng là tràn.
- Bài con lặp lại thì **memoization**: Fibonacci từ O(2ⁿ) xuống O(n).
- Binary search đúng khi giữ được **invariant** của đoạn `[lo, hi)` qua mỗi vòng, kể cả mảng rỗng.
- Ba bug kinh điển: `(low + high) / 2` tràn số, lệch một (off-by-one), vòng lặp không co lại.

**Đọc tiếp nếu:** bạn sắp duyệt một hàm đệ quy hay binary search do AI viết, hoặc service vừa ném `StackOverflowError` trên dữ liệu thật.
:::

::::sheet
### Đệ quy cần gì
Hàm **đệ quy** gọi lại chính nó với đầu vào nhỏ hơn. Cần **base case** (điều kiện dừng) và **quan hệ truy hồi** luôn tiến gần base case, thiếu một trong hai là vô hạn.

```java
static long factorial(int n) {
  if (n == 0) return 1;          // base case
  return n * factorial(n - 1);   // truy hồi
}
```

### Đệ quy và call stack
Mỗi lời gọi tốn một **stack frame**, độ sâu `d` tốn O(d) stack. Java **không có tail-call optimization**, stack mặc định 1–2 MB tràn ở vài chục nghìn tầng.

| Độ sâu | Trong Java |
| --- | --- |
| O(log n): binary search, merge sort | An toàn, 10⁹ chỉ ~30 tầng |
| O(n): linked list dài, DFS đường thẳng | Dùng vòng lặp hoặc `ArrayDeque` |

### Memoization
Khi đệ quy tính **cùng một bài con nhiều lần**, lưu kết quả vào bảng và trả ngay lần sau: **đổi bộ nhớ lấy thời gian**. Fibonacci từ O(2ⁿ) xuống O(n).

```mermaid
flowchart TD
  F5["F(5)"] --> F4["F(4)"]
  F5 --> F3a["F(3)"]
  F4 --> F3b["F(3) tính lại"]
  F4 --> F2a["F(2)"]
  F3a --> F2b["F(2) tính lại"]
```

### Binary search
Mảng **đã sắp xếp**: so với phần tử giữa, bỏ một nửa mỗi bước, **O(log n)**: một triệu phần tử chỉ ~20 lần so sánh.

```java
int low = 0, high = a.length - 1;
while (low <= high) {
  int mid = (low + high) >>> 1; // không tràn
  if (a[mid] < key) low = mid + 1;
  else if (a[mid] > key) high = mid - 1;
  else return mid;
}
return -(low + 1); // vị trí cần chèn
```

### Ba bài phỏng vấn kinh điển
Bản dịch thẳng từ định nghĩa thường chậm hoặc có bug. Bản tốt hơn:

- **Số nguyên tố**: thử chia tới √n, bỏ số chẵn
- **Fibonacci**: vòng lặp hai biến, O(n), bộ nhớ O(1)
- **Palindrome**: hai con trỏ, đi tới giữa chuỗi
- Nhiều số trong khoảng: sàng Eratosthenes

### Ghi nhớ
- Mảng nhỏ: linear search có khi nhanh hơn binary search.
- `int` tràn từ `13!` và `F(47)`; `long` tới `20!`, `F(92)`.
- Java tràn số âm thầm; dùng `Math.addExact` để bị báo.
- Binary search dùng được cho mọi hàm đơn điệu.
### Điểm phỏng vấn
- Vì sao đệ quy sâu nguy hiểm trong Java? → Không có tail-call, tràn stack ở vài chục nghìn tầng.
- Bug kinh điển của binary search? → `(low + high) / 2` tràn số với mảng lớn.
- Fibonacci nhanh hơn thế nào? → Memoization hoặc vòng lặp, O(n).
### Lỗi thường gặp
- Bắt `StackOverflowError` để chữa cháy thay vì đổi sang vòng lặp.
- Palindrome đệ quy với base case `len == 1`: chuỗi độ dài chẵn lỗi.
- `computeIfAbsent` gọi đệ quy: `ConcurrentModificationException`.
::::

## 1. Vấn đề

Hàm binary search tra giá chạy đúng ba năm, tới ngày bảng giá vượt 1,1 tỷ phần tử thì ném `ArrayIndexOutOfBoundsException` với index âm. Cùng tuần, hàm đệ quy duyệt cây comment ném `StackOverflowError` ở một nhánh comment sâu 100.000 tầng.

## 2. Ý chính

Cả hai thuật toán đều chia nhỏ bài toán. Bug nằm ở **biên**: đoạn đang xét có co lại không, và tài nguyên ẩn (phạm vi `int`, stack) có đủ không. Viết invariant trước khi viết vòng lặp: với nửa mở `[lo, hi)`, mọi phần tử trước `lo` nhỏ hơn `key`, mọi phần tử từ `hi` trở đi ≥ `key`, và mỗi vòng `hi - lo` giảm.

| Bug | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Tràn số ở `mid` | index âm, mảng trên ~1 tỷ phần tử | `low + high` vượt `Integer.MAX_VALUE` |
| Lệch một | sót phần tử cuối, đọc `a[n]` | trộn `[lo, hi]` với `[lo, hi)` |
| Vòng lặp không co | treo khi còn hai phần tử | `lo = mid` với `mid` làm tròn xuống |
| Đệ quy quá sâu | `StackOverflowError` | độ sâu tăng theo input |

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đệ quy | độ sâu O(log n) hoặc nhỏ: chia để trị, cây cân bằng | độ sâu tăng theo input: linked list, cây do người dùng tạo |
| Vòng lặp + `ArrayDeque` | độ sâu phụ thuộc dữ liệu | cấu trúc nông, bản đệ quy rõ hơn |
| Binary search | dữ liệu đã sắp, truy cập ngẫu nhiên O(1), hàm đơn điệu | linked list, dữ liệu chưa sắp |

## 3. Trong Java

```java
// Vị trí nhỏ nhất i sao cho a[i] >= key; trả a.length nếu không có
static int lowerBound(int[] a, int key) {
    int lo = 0, hi = a.length;           // nửa mở [lo, hi): mảng rỗng vẫn đúng
    while (lo < hi) {
        int mid = (lo + hi) >>> 1;       // không tràn kể cả khi lo + hi > MAX_VALUE
        if (a[mid] < key) lo = mid + 1;  // a[mid] chắc chắn nằm trước kết quả
        else hi = mid;                   // a[mid] có thể là kết quả, giữ lại
    }
    return lo;
}
// lowerBound([1, 3, 3, 5], 3) = 1; lowerBound([], 7) = 0

int i = Arrays.binarySearch(prices, key);  // không thấy: -(vị trí chèn) - 1; trùng: không chắc vị trí nào
```

Ngôn ngữ khác: Go có `sort.Search`, Python có `bisect_left`; Python không tràn số nhưng vẫn lệch một và vẫn giới hạn độ sâu đệ quy (1.000 mặc định).

::::deep[Call stack, memoization và các bài kinh điển]
- Mỗi lời gọi đệ quy đẩy một **stack frame** (tham số, biến cục bộ, địa chỉ trả về). Stack mặc định cỡ 1–2 MB mỗi thread; vài chục nghìn tầng là `StackOverflowError`.
- **Memoization**: lưu kết quả bài con vào mảng. Không gọi đệ quy bên trong `HashMap.computeIfAbsent`: nó ném `ConcurrentModificationException`.
- **Số nguyên tố**: thử chia tới `√n` (`i * i <= n`, dùng `long` để không tràn).
- **Palindrome**: hai con trỏ từ hai đầu, O(n) thời gian, O(1) bộ nhớ; bản `substring` đệ quy tạo chuỗi mới mỗi tầng, O(n²).
- **Hàm đơn điệu**: binary search dùng được cho câu hỏi "giá trị nhỏ nhất x sao cho điều kiện đúng" (ví dụ dung lượng tối thiểu), không chỉ cho mảng.
::::

## 4. Làm việc với AI

**Giao cho AI:** test biên, property test so với linear search trên 10.000 mảng ngẫu nhiên, đổi hàm đệ quy sang bản `ArrayDeque`.

**Tự kiểm trong code AI viết:**

- [ ] `mid` tính bằng `lo + (hi - lo) / 2` hoặc `(lo + hi) >>> 1`.
- [ ] Một quy ước đoạn duy nhất: `hi = a.length` đi với `lo < hi`, `hi = a.length - 1` đi với `lo <= hi`.
- [ ] Mỗi nhánh làm đoạn co lại; sau vòng lặp kiểm `lo < a.length` trước khi đọc `a[lo]`.
- [ ] Có phần tử trùng thì nói rõ trả vị trí nào.
- [ ] Hàm đệ quy ghi độ sâu tối đa; sâu theo input thì đã đổi sang vòng lặp.

## 5. Bài tập

### Bài 1: Duyệt binary search AI viết

AI ghi "tìm vị trí cuối cùng ≤ key, O(log n), đã test với `[1, 3, 5]`". Với `[1, 3]` và `key = 3` thì hàm treo. Tìm lỗi, nêu test chứng minh, sửa.

```java
static int lastAtMost(int[] a, int key) {
    int lo = 0, hi = a.length - 1;
    while (lo < hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] <= key) lo = mid;
        else hi = mid - 1;
    }
    return lo;
}
```

::::deep[Lời giải Bài 1]
- **Vòng lặp không co**: `lo = 0, hi = 1` thì `mid = 0`, `a[0] <= 3` nên `lo = 0` mãi. Sửa bằng làm tròn lên `mid = (lo + hi + 1) >>> 1`, hoặc chuyển sang nửa mở: `upperBound(a, key) - 1`.
- **Tràn số**: `(lo + hi) / 2` tràn khi mảng trên ~1 tỷ phần tử.
- **Mảng rỗng và key nhỏ hơn mọi phần tử**: hàm trả 0, đọc như "phần tử 0 ≤ key" là sai; phải trả -1.
- Test: `[1, 3]` với key 3 (treo), `[]` với key 5, `[4, 6]` với key 1, và property test so với linear search.
::::

### Bài 2: Chọn cấu trúc tra giá theo bậc

Bảng giá ship có 2.000 bậc cân nặng (0 g, 500 g, 1.000 g…), cần "giá của bậc lớn nhất ≤ cân nặng", đọc 5.000 lần/giây, bảng đổi vài lần một tháng. AI đưa ba phương án: (A) `HashMap<Integer, Price>` theo cân nặng; (B) mảng đã sắp + binary search; (C) `TreeMap.floorEntry`. Chọn, nêu lý do.

::::deep[Lời giải Bài 2]
- **A** không trả lời được "bậc lớn nhất ≤ x": `HashMap` chỉ tra đúng khoá, phải làm tròn cân nặng về bậc trước, mà đó chính là bài toán.
- **B** và **C** đều O(log n) và đúng. Chọn **C** khi bảng thay đổi trong lúc chạy (thêm, xoá bậc O(log n), code rõ nghĩa); chọn **B** khi bảng gần như cố định và cần ít bộ nhớ, ít cache miss nhất: mảng liền kề nhanh hơn cây đỏ đen ở cùng Big-O.
- Bảng đổi vài lần một tháng: dựng lại mảng immutable mỗi lần đổi và thay tham chiếu (`volatile`), đọc không cần lock.
::::

## Tóm tắt

- Đệ quy: base case, tiến về base case, và biết độ sâu tối đa.
- Java không tối ưu tail call; sâu theo input thì dùng vòng lặp + `ArrayDeque`.
- Bài con lặp lại: memoization bằng mảng.
- Binary search: viết invariant `[lo, hi)` trước; `mid` không tràn; mỗi nhánh co đoạn.
- Ưu tiên thư viện chuẩn; tự viết thì có property test so với linear search.

Đọc thêm: [Merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| base case | /beɪs keɪs/ | trường hợp cơ sở | "The base case is n equals zero, which returns one." |
| recurrence relation | /rɪˈkɜːrəns rɪˈleɪʃən/ | quan hệ truy hồi | "The recurrence is f of n equals f of n minus one plus f of n minus two." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi | "Each recursive call pushes a new frame onto the call stack." |
| stack overflow | /stæk ˈoʊvərfloʊ/ | tràn stack | "Deep recursion on a long list can cause a stack overflow." |
| memoization | /ˌmɛmoʊɪˈzeɪʃən/ | đệ quy có nhớ | "With memoization each subproblem is solved only once." |
| overlapping subproblems | /ˌoʊvərˈlæpɪŋ ˈsʌbˌprɑːbləmz/ | bài con chồng lặp | "Fibonacci has overlapping subproblems, so DP helps." |
| tail call | /teɪl kɔːl/ | lời gọi đuôi | "The JVM doesn't eliminate tail calls." |
| integer overflow | /ˈɪntɪdʒər ˈoʊvərfloʊ/ | tràn số nguyên | "Computing the midpoint as low plus high can cause integer overflow." |
| insertion point | /ɪnˈsɜːrʃən pɔɪnt/ | vị trí chèn | "Arrays.binarySearch encodes the insertion point as a negative number." |
| monotonic | /ˌmɑːnəˈtɑːnɪk/ | đơn điệu | "You can binary search any monotonic predicate, not just arrays." |
