---
title: "Đệ quy, tìm kiếm nhị phân và các thuật toán thông dụng"
description: "Đệ quy và call stack trong JVM, memoization, tìm kiếm tuyến tính và nhị phân cùng các bug kinh điển, số nguyên tố, Fibonacci, palindrome, kèm các bài tập đệ quy có lời giải."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [recursion, memoization, binary-search, stack-overflow-error, fibonacci, integer-overflow]
---

> Cụm bài **Thuật toán cơ bản**: [1. Big-O và sắp xếp O(n²)](/posts/thuat-toan-co-ban) · **2. Đệ quy và tìm kiếm nhị phân** · [3. Merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2)

:::summary
```mermaid
flowchart LR
  P["Chia nhỏ bài toán"] --> R["Đệ quy: base case, tiến về base case, độ sâu"]
  P --> B["Binary search: bất biến lo, hi và mid không tràn"]
  R --> S["Sâu theo input: vòng lặp + ArrayDeque"]
  B --> E["Đoạn rỗng, phần tử trùng, mảng trên 1 tỷ"]
```

- Đệ quy cần base case và mỗi lời gọi phải tiến gần base case; thiếu một là chạy mãi.
- Độ sâu `d` tốn O(d) stack; Java không có tail-call optimization, vài chục nghìn tầng là tràn.
- Bài con lặp lại thì memoization: Fibonacci từ O(2ⁿ) xuống O(n).
- Binary search đúng khi giữ được bất biến của đoạn `[lo, hi)` qua mỗi vòng, kể cả mảng rỗng.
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

## 1. Vấn đề thật

Hàm binary search tra giá chạy đúng ba năm, tới ngày bảng giá vượt 1,1 tỷ phần tử thì ném `ArrayIndexOutOfBoundsException` với index âm. Cùng tuần, hàm đệ quy duyệt cây comment ném `StackOverflowError` ở một thread sâu 100.000 tầng.

## 2. Vì sao code đúng với test nhỏ lại sai trên dữ liệu thật

**Ý chính:** cả hai thuật toán đều chia nhỏ bài toán; bug nằm ở biên: đoạn đang xét có co lại không, và tài nguyên ẩn (phạm vi `int`, stack) có đủ không.

```mermaid
flowchart TD
  S["lo = 0, hi = n"] --> C{"lo < hi?"}
  C -- "không" --> D["trả lo: vị trí đầu tiên a[i] >= key"]
  C -- "có" --> M["mid = lo + (hi - lo) / 2"]
  M --> Q{"a[mid] < key?"}
  Q -- "có" --> L["lo = mid + 1"] --> C
  Q -- "không" --> H["hi = mid"] --> C
```

| Bug | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Tràn số ở `mid` | index âm, mảng trên ~1 tỷ phần tử | `low + high` vượt `Integer.MAX_VALUE` |
| Lệch một | sót phần tử cuối, đọc `a[n]` | trộn `[lo, hi]` với `[lo, hi)` |
| Vòng lặp không co | treo khi còn hai phần tử | `lo = mid` với `mid` làm tròn xuống |
| Mảng rỗng, phần tử trùng | đọc `a[0]` của mảng rỗng | thiếu kiểm tra sau vòng lặp |
| Đệ quy quá sâu | `StackOverflowError` | độ sâu tăng theo input, stack mỗi thread cố định |

Lỗi không riêng Java: C, C++, Go đều tràn số nguyên; Python không tràn số nhưng vẫn lệch một và vẫn giới hạn độ sâu đệ quy.

## 3. Mô hình tư duy

**Ý chính:** viết bất biến trước khi viết vòng lặp; với đệ quy, hỏi độ sâu tối đa trước khi hỏi code có gọn không.

- **Binary search:** dùng nửa mở `[lo, hi)`. Bất biến: trước `lo` đều nhỏ hơn `key`, từ `hi` trở đi đều ≥ `key`; mỗi vòng `hi - lo` giảm.
- **Đệ quy:** base case, bước tiến về base case, ngân sách độ sâu.

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đệ quy | độ sâu O(log n) hoặc có giới hạn nhỏ: chia để trị, cây cân bằng | độ sâu tăng theo input: linked list, cây do người dùng tạo |
| Vòng lặp + `ArrayDeque` | độ sâu phụ thuộc dữ liệu | cấu trúc nông, bản đệ quy rõ hơn nhiều |
| Memoization | bài con chồng lặp (Fibonacci, DP) | bài con không lặp: chỉ tốn bộ nhớ |
| Binary search | dữ liệu đã sắp, truy cập ngẫu nhiên O(1), hàm đơn điệu | linked list, dữ liệu chưa sắp, mảng vài chục phần tử |
| `HashMap` | tra đúng khoá | cần "khoá lớn nhất ≤ x" |

## 4. Trong Java

**Ý chính:** ưu tiên `Arrays.binarySearch`; cần vị trí đầu tiên thì viết lower bound nửa mở, `mid` không tràn.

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

// Thư viện chuẩn: không thấy thì trả -(insertionPoint) - 1
int i = Arrays.binarySearch(prices, key);

// Đệ quy sâu theo dữ liệu: đổi sang stack trên heap
Deque<Node> stack = new ArrayDeque<>();
```

Ngôn ngữ khác: Go có `sort.Search` và `slices.BinarySearch`; C# có `Array.BinarySearch` trả bù bit của vị trí chèn; Python có `bisect_left`. Big-O ở [phần 1](/posts/thuat-toan-co-ban); đệ quy ở đây là nền cho merge sort và quick sort ở [phần 3](/posts/thuat-toan-co-ban-phan-2).

::::deep[Đệ quy: base case, các bước giải, giai thừa và call stack]
**1.1. Khái niệm**

| Thành phần | Vai trò |
| --- | --- |
| **Base case** (trường hợp cơ sở) | Bài nhỏ nhất có đáp án ngay: điều kiện dừng |
| **Quan hệ truy hồi** (recurrence) | Biểu diễn qua bài con **nhỏ hơn**, mỗi lần gọi tiến gần base case |

Thiếu một trong hai là đệ quy vô hạn.

**1.2. Các bước giải một bài bằng đệ quy**

| # | Bước |
| --- | --- |
| 1 | **Định nghĩa hàm** `f`: nhận gì, trả về gì |
| 2 | **Xác định base case** |
| 3 | **Xác định quan hệ truy hồi**: bài con gần base case hơn |
| 4 | **Kết hợp** kết quả bài con thành kết quả bài lớn |

**1.3. Case study: giai thừa**

`0! = 1`, `n! = n · (n-1)!` với `n > 0`; base case là `n == 0`.

```java
static long factorial(int n) {
    if (n < 0) throw new IllegalArgumentException("n must be >= 0");
    if (n == 0) return 1;                 // base case
    return n * factorial(n - 1);          // recurrence
}
```

`int` tràn từ `13!`, `long` chỉ tới `20!`; lớn hơn cần `BigInteger`.

```
factorial(4) = 4 * factorial(3)
             = 4 * 3 * factorial(2)
             = 4 * 3 * 2 * factorial(1)
             = 4 * 3 * 2 * 1 * factorial(0)   <- base case
             = 4 * 3 * 2 * 1 * 1
             = 24
```

Mỗi lần gọi tạo một **stack frame** (tham số, biến cục bộ, địa chỉ trả về); frame chồng lên tới base case rồi gỡ dần:

```mermaid
sequenceDiagram
  participant M as main
  participant F4 as factorial(4)
  participant F3 as factorial(3)
  participant F2 as factorial(2)
  participant F1 as factorial(1)
  participant F0 as factorial(0)
  M->>F4: gọi
  F4->>F3: gọi
  F3->>F2: gọi
  F2->>F1: gọi
  F1->>F0: gọi
  F0-->>F1: 1
  F1-->>F2: 1
  F2-->>F3: 2
  F3-->>F4: 6
  F4-->>M: 24
```

**1.4. Đặc điểm của đệ quy**

Có rẽ nhánh (`if-else`, `switch`) tách base case, và mỗi lời gọi làm bài **nhỏ đi**. Độ sâu O(log n) thì dùng đệ quy; tuyến tính theo input thì dùng vòng lặp.

**Đệ quy vs vòng lặp**
Mọi hàm đệ quy có một hoặc nhiều base case.

:::tradeoff[Đệ quy vs vòng lặp]{level=junior}
- **Ưu:** code ngắn, dễ đọc khi bài toán có cấu trúc đệ quy tự nhiên (cây, chia để trị, quay lui).
- **Nhược:** có thể chậm (overhead gọi hàm, tính lặp), khó theo dõi, dễ vô hạn nếu sai base case, và **tốn stack**: độ sâu `d` tốn O(d) bộ nhớ.
- Quy tắc trong Java: độ sâu O(log n) hoặc nhỏ, có giới hạn thì dùng đệ quy; độ sâu tăng tuyến tính theo input thì dùng vòng lặp.
:::
::::

::::deep[Đệ quy và call stack trong JVM]
:::pitfall[Đệ quy sâu làm tràn stack của JVM, và Java không có tail-call optimization]{level=senior}
Stack mỗi thread cố định (`-Xss`, mặc định 1 MB trên x64, 2 MB trên AArch64); hàm gần như rỗng tràn ở vài chục nghìn tầng với **`StackOverflowError`**. `return f(n - 1, acc)` vẫn tốn một frame mỗi tầng: độ sâu `n = 10⁵` thì chuyển sang vòng lặp hoặc `ArrayDeque`.
:::

**Chi tiết stack, -Xss và cách vá**
- Chỉnh bằng `-Xss` (ví dụ `-Xss1m`), mặc định 1024 KB trên Linux/x64 và macOS/x64, 2048 KB trên Linux/AArch64 và macOS/AArch64 (man page JDK 25); Windows tuỳ cấu hình bộ nhớ ảo. `StackOverflowError` là một `Error`, không phải `Exception`, không nên bắt để chữa cháy.
- Số tầng tối đa phụ thuộc kích thước frame (số tham số, biến cục bộ, đã JIT hay chưa). Mình đo hàm đệ quy chỉ tăng một biến đếm, stack mặc định 2 MB (macOS/AArch64). JDK 21 và JDK 25 tràn ở 20.580 đến 46.862 tầng tuỳ lần chạy, vì JIT biên dịch sớm hay muộn. `sum(100_000)` luôn tràn. Con số cũ "~20.000 tầng" là mức thấp của khoảng này. Độ sâu `n = 10⁵` (duyệt linked list dài, DFS trên đồ thị dạng đường thẳng) là **không an toàn**.
- **Java không có tail-call optimization**: không tái dùng frame cho lời gọi nằm cuối hàm. Stack tự quản lý (`ArrayDeque`) nằm trên heap.
- Chạy trong `Thread` riêng với stack lớn (`new Thread(null, task, "deep", 512L * 1024 * 1024)`) chỉ là cách vá, không phải thiết kế tốt.
- Độ sâu O(log n) (binary search, merge sort, quick sort cài đúng) thì an toàn: `n = 10⁹` chỉ ~30 tầng.
::::

::::deep[Memoization: top-down, bottom-up và bẫy `computeIfAbsent`]
**Memoization** lưu kết quả bài con vào bảng, gặp lại trả ngay: **đổi bộ nhớ lấy thời gian**. Fibonacci từ O(2ⁿ) xuống O(n).

:::pitfall[`HashMap.computeIfAbsent` ném `ConcurrentModificationException` khi memo hoá đệ quy]{level=mid}
Từ Java 9, hàm trong `computeIfAbsent` mà sửa chính map đó (lời gọi đệ quy làm vậy) thì ném lỗi. Dùng `get` rồi `put` như `fibMemo` ở phần 3.2, hoặc mảng.
:::

**Top-down, bottom-up**
:::tradeoff[Memoization: đổi bộ nhớ lấy thời gian]{level=mid}
Khi đệ quy gọi **cùng một bài con nhiều lần**, memoization lưu kết quả từng bài con vào bảng (map hoặc mảng) và trả ngay ở lần sau. Độ phức tạp thường giảm từ hàm mũ xuống đa thức, đổi lại tốn bộ nhớ cho bảng.

Đây là **quy hoạch động top-down**; vòng lặp từ bài nhỏ lên bài lớn là **bottom-up**. Ví dụ Fibonacci (phần 3.2): đệ quy thuần O(2ⁿ), có nhớ O(n) thời gian và O(n) bộ nhớ, bottom-up giữ hai giá trị cuối thì bộ nhớ O(1). Các bài quy hoạch động kiểu phỏng vấn (đổi tiền, LIS, LCS, knapsack) có ở [bài luyện phỏng vấn đồ thị và quy hoạch động](/posts/do-thi-va-quy-hoach-dong).
:::
::::

::::deep[Live coding: Fibonacci và tam giác Pascal]
- **"Fibonacci Number":** trả `F(n)` (`F(0) = 0`, `F(1) = 1`); lời giải ở phần 3.2.
- **"Pascal's Triangle":** sinh `numRows` hàng; mỗi hàng đầu cuối là 1, giữa là tổng hai số trên. O(numRows²).

**Lời giải Pascal's Triangle: bản vòng lặp và bản đệ quy**
Cả bản lặp và bản đệ quy đều O(numRows²), đúng bằng số phần tử phải sinh.

```java
static List<List<Integer>> generate(int numRows) {
    List<List<Integer>> rows = new ArrayList<>();
    for (int r = 0; r < numRows; r++) {
        List<Integer> row = new ArrayList<>(r + 1);
        for (int c = 0; c <= r; c++) {
            if (c == 0 || c == r) row.add(1);
            else row.add(rows.get(r - 1).get(c - 1) + rows.get(r - 1).get(c));
        }
        rows.add(row);
    }
    return rows;   // generate(5) = [[1], [1,1], [1,2,1], [1,3,3,1], [1,4,6,4,1]]
}
```

Bản đệ quy cho một hàng: base case là hàng 0 = `[1]`, hàng `r` tính từ hàng `r - 1`.

```java
static List<Integer> pascalRow(int r) {
    if (r == 0) return List.of(1);
    List<Integer> prev = pascalRow(r - 1);
    List<Integer> row = new ArrayList<>(r + 1);
    row.add(1);
    for (int c = 1; c < r; c++) row.add(prev.get(c - 1) + prev.get(c));
    row.add(1);
    return row;
}
```
::::

::::deep[Linear search và binary search: chạy tay, bản lặp, bản đệ quy]
**2.1. Tìm kiếm tuyến tính (linear search)**

So lần lượt từng phần tử; hết mảng thì trả `-1`.

```java
static int linearSearch(int[] a, int key) {
    for (int i = 0; i < a.length; i++)
        if (a[i] == key) return i;
    return -1;
}
```

| | Linear search | Binary search |
| --- | --- | --- |
| Độ phức tạp | O(n) | O(log n) |
| Cần gì | Duyệt tuần tự được (kể cả linked list) | Đã sắp xếp, truy cập ngẫu nhiên O(1) |
| Mảng vài chục phần tử | Thường **nhanh hơn**: thân thiện cache, dễ đoán nhánh | Chậm hơn |

**2.2. Tìm kiếm nhị phân (binary search)**

Mảng **đã sắp xếp**: so `key` với phần tử giữa, nhỏ hơn thì tìm **nửa trái**, lớn hơn thì **nửa phải**. Đoạn co một nửa mỗi bước: một triệu phần tử chỉ ~20 lần so sánh.

```mermaid
flowchart TD
  S["low = 0, high = n - 1"] --> C{"low <= high?"}
  C -- "không" --> NF["không tìm thấy"]
  C -- "có" --> M["mid = (low + high) >>> 1"]
  M --> Q{"so a[mid] với key"}
  Q -- "a[mid] < key" --> R["low = mid + 1"] --> C
  Q -- "a[mid] > key" --> L["high = mid - 1"] --> C
  Q -- "bằng" --> F["trả về mid"]
```

**Chạy tay**: tìm `key = 11` trong `[2, 4, 7, 10, 11, 45, 50, 59, 60, 66, 69, 70, 79]` (13 phần tử).

| Bước | low | high | mid | a[mid] | Quyết định |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 | 12 | 6 | 50 | 50 > 11, bỏ nửa phải: `high = 5` |
| 2 | 0 | 5 | 2 | 7 | 7 < 11, bỏ nửa trái: `low = 3` |
| 3 | 3 | 5 | 4 | 11 | bằng, trả về index **4** |

3 lần so sánh, linear cần 5. Tối đa ⌊log₂ n⌋ + 1 bước: 13 phần tử 4 bước, một triệu 20 bước.

Bản **vòng lặp** (nên dùng thực tế, không tốn stack):

```java
static int binarySearch(int[] a, int key) {
    int low = 0, high = a.length - 1;
    while (low <= high) {
        int mid = (low + high) >>> 1;
        if (a[mid] < key) low = mid + 1;
        else if (a[mid] > key) high = mid - 1;
        else return mid;
    }
    return -(low + 1);   // giống JDK: mã hoá vị trí cần chèn
}
```

Bản **đệ quy** (độ sâu O(log n), base case là đoạn rỗng):

```java
static int binarySearch(int[] a, int key, int low, int high) {
    if (low > high) return -1;                       // base case: đoạn rỗng
    int mid = low + (high - low) / 2;
    if (key < a[mid]) return binarySearch(a, key, low, mid - 1);
    if (key > a[mid]) return binarySearch(a, key, mid + 1, high);
    return mid;
}
// gọi: binarySearch(a, key, 0, a.length - 1)
```

:::pitfall[`mid = (low + high) / 2` bị tràn số trong binary search trên mảng rất lớn]{level=mid}
`low + high` vượt `Integer.MAX_VALUE` thì thành số âm, ném `ArrayIndexOutOfBoundsException`. Dùng `low + (high - low) / 2` hoặc `(low + high) >>> 1`.
:::

`Arrays.binarySearch(a, key)` và `Collections.binarySearch(list, key)` trả index, không thấy thì trả `-(insertionPoint) - 1`. Có phần tử trùng mà cần vị trí đầu tiên thì tự viết **lower bound**:

```java
// index nhỏ nhất i sao cho a[i] >= key (bằng a.length nếu không có)
static int lowerBound(int[] a, int key) {
    int lo = 0, hi = a.length;           // nửa mở [lo, hi)
    while (lo < hi) {
        int mid = (lo + hi) >>> 1;
        if (a[mid] < key) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}
```
::::

::::deep[Bug tràn số của JDK, thư viện chuẩn và hàm đơn điệu]
- Hình dung binary search: tra từ điển giấy, mở giữa cuốn rồi bỏ hẳn nửa không chứa từ cần tìm. Ba biến `low`, `high`, `mid` đánh dấu đầu, cuối, giữa đoạn đang xét.
- Tràn xảy ra với mảng trên ~1 tỷ phần tử. `Arrays.binarySearch` của JDK từng mang bug này khoảng chín năm; năm 2006 Joshua Bloch, người viết hàm đó, mới công bố lỗi (JDK-5045582). `>>>` là dịch phải không dấu, coi tổng bị tràn là số không dấu 32 bit.
- Giá trị `-(insertionPoint) - 1` cho biết luôn chỗ cần chèn để giữ thứ tự. Có phần tử trùng thì JDK không đảm bảo trả vị trí nào.
- `Collections.binarySearch` trên `LinkedList` vẫn đúng nhưng phải duyệt list để tới `mid`, nên thành O(n).

:::til[Binary search áp dụng cho mọi hàm đơn điệu, không chỉ mảng]{level=mid}
Binary search áp dụng cho mọi **hàm đơn điệu** (chỉ tăng hoặc chỉ giảm), ví dụ "capacity nhỏ nhất để xử lý kịp trong T giây", hay `git bisect` tìm commit gây lỗi. Index B-tree trong database cũng dựa trên ý chia khoảng tương tự.
:::
::::

::::deep[Số nguyên tố: thử chia tới √n]
| Bài | Bản dịch thẳng | Bản tốt hơn |
| --- | --- | --- |
| Số nguyên tố | Thử chia 2 tới `n - 1`, O(n) | Tới **√n**, bỏ số chẵn: O(√n) |
| Fibonacci | Đệ quy thuần, hàm mũ | Vòng lặp hai biến: O(n), bộ nhớ O(1) |
| Palindrome | Đệ quy `substring`, O(n²) | Hai con trỏ tới giữa: O(n), O(1) |

**3.1. Kiểm tra số nguyên tố**

Nếu `n = a · b` với `a ≤ b` thì `a ≤ √n`, nên chỉ cần thử tới √n.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int i = 3; (long) i * i <= n; i += 2)   // ép long để i*i không tràn
        if (n % i == 0) return false;
    return true;
}
```

Với `n = 2.147.483.647`, thử hết cần ~2 tỷ phép chia, cách này ~23 nghìn. Nhiều số trong khoảng: **sàng Eratosthenes**, O(n log log n).

**Định nghĩa và con số**
Số nguyên tố là số tự nhiên lớn hơn 1, chỉ chia hết cho 1 và chính nó. Bỏ số chẵn thì nhanh gấp đôi. 2.147.483.647 là số nguyên tố lớn nhất vừa `int`.
::::

::::deep[Fibonacci: đệ quy thuần, có nhớ và vòng lặp hai biến]
`F(0) = 0`, `F(1) = 1`, `F(n) = F(n-1) + F(n-2)`. Đệ quy thuần đúng nhưng tính lại `F(3)`, `F(2)`... nhiều lần:

```java
static long fibNaive(int n) {
    if (n <= 1) return n;
    return fibNaive(n - 1) + fibNaive(n - 2);
}
```

```mermaid
flowchart TD
  F5["F(5)"] --> F4["F(4)"]
  F5 --> F3a["F(3)"]
  F4 --> F3b["F(3)"]
  F4 --> F2a["F(2)"]
  F3a --> F2b["F(2)"]
  F3a --> F1a["F(1)"]
  F3b --> F2c["F(2)"]
  F3b --> F1b["F(1)"]
```

~**O(1.618ⁿ)** lời gọi: `fibNaive(50)` chạy hàng phút. Có nhớ thì mỗi `F(k)` tính một lần, O(n):

```java
static long fibMemo(int n, Map<Integer, Long> memo) {
    if (n <= 1) return n;
    Long cached = memo.get(n);
    if (cached != null) return cached;
    long value = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
    memo.put(n, value);
    return value;
}
```

:::pitfall[Fibonacci vòng lặp dùng mảng bị lỗi khi `n = 0`]{level=junior}
`new int[1]` rồi gán `f[1] = 1` ném `ArrayIndexOutOfBoundsException`. Chỉ cần hai giá trị gần nhất:

```java
static long fib(int n) {
    if (n < 0) throw new IllegalArgumentException("n must be >= 0");
    if (n == 0) return 0;
    long prev = 0, cur = 1;
    for (int i = 2; i <= n; i++) {
        long next = prev + cur;
        prev = cur;
        cur = next;
    }
    return cur;
}
```
:::

:::pitfall[Java tràn số nguyên âm thầm: Fibonacci tràn `int` từ F(47)]{level=junior}
`int` chứa tới `F(46) = 1.836.311.903`, `long` tới `F(92)`. Java quay vòng không báo; muốn bị báo dùng `Math.addExact`.
:::

**Fibonacci: thêm về độ phức tạp và số lớn**
- O(1.618ⁿ) thường nói gọn là O(2ⁿ). Đệ quy có nhớ: O(n) thời gian, O(n) bộ nhớ.
- Bản lỗi hay gặp dùng mảng `f[0..n]`; bản hai biến chỉ tốn bộ nhớ O(1).
- Lớn hơn `F(92)` thì dùng `BigInteger`, hoặc đề sẽ yêu cầu lấy modulo (thường `10⁹ + 7`).
- Còn có cách O(log n) bằng lũy thừa ma trận hoặc "fast doubling", hay được hỏi ở vòng khó.
::::

::::deep[Palindrome: hai con trỏ thay cho `substring`]
Đọc xuôi hay ngược như nhau, ví dụ `"radar"`, `"level"`.

:::pitfall[Kiểm tra palindrome đệ quy bằng `substring` với base case `len == 1` bị lỗi và tốn O(n²)]{level=junior}
Chuỗi chẵn như `"abba"` rút về `""` rồi `charAt(0)` ném `StringIndexOutOfBoundsException`; mỗi tầng `substring` copy O(n). Truyền hai chỉ số `i`, `j`, dừng khi `i >= j`.
:::

```java
static boolean isPalindrome(String s, int i, int j) {
    if (i >= j) return true;                     // đã gặp nhau: chuỗi rỗng hoặc 1 ký tự
    if (s.charAt(i) != s.charAt(j)) return false;
    return isPalindrome(s, i + 1, j - 1);
}
// gọi: isPalindrome(s, 0, s.length() - 1)
```

Bản vòng lặp chỉ cần đi tới giữa: O(n) thời gian, O(1) bộ nhớ.

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--)
        if (s.charAt(i) != s.charAt(j)) return false;
    return true;
}
```

**Hai bug của bản substring và các biến thể**
- Bản đệ quy hay gặp so ký tự đầu với cuối rồi gọi trên `substring(1, len - 1)`. Base case chỉ có `len == 1`: chuỗi độ dài **chẵn** rút thành `"bb"` rồi `""`; chuỗi rỗng truyền vào từ đầu cũng lỗi. Base case đúng là `len <= 1`.
- Từ Java 7u6, `substring` copy chứ không dùng chung mảng nữa, nên tổng **O(n²)** thời gian và bộ nhớ.
- Bản vòng lặp hay gặp duyệt **toàn bộ** chuỗi nên so mỗi cặp hai lần.
- Bản đệ quy hai chỉ số cũng O(n) thời gian nhưng tốn O(n) stack: chuỗi vài trăm nghìn ký tự có thể gây `StackOverflowError`.
- Biến thể hay hỏi thêm: bỏ qua ký tự không phải chữ/số và không phân biệt hoa thường.
::::

::::deep[Xem minh hoạ trực quan]
**Ý chính:** animation từng bước (sách của Y. Daniel Liang); thử key có và không có trong mảng.

- Linear search: <https://liveexample.pearsoncmg.com/dsanimation13ejava/LinearSearcheBook.html>
- Binary search: <https://liveexample.pearsoncmg.com/dsanimation13ejava/BinarySearcheBook.html>
::::

## 5. Làm việc với AI

**Ý chính:** AI viết binary search và đệ quy nhanh nhưng hay sai ở biên; kiểm biên bằng test, không bằng đọc lướt.

**Giao cho AI:** sinh test biên, viết property test so với linear search trên mảng ngẫu nhiên, đổi hàm đệ quy sang bản `ArrayDeque`.

**Tự kiểm trong code AI viết:**

- [ ] `mid` tính bằng `lo + (hi - lo) / 2` hoặc `(lo + hi) >>> 1`, không phải `(lo + hi) / 2`.
- [ ] Một quy ước đoạn duy nhất: `hi = a.length` đi với `lo < hi`, `hi = a.length - 1` đi với `lo <= hi`.
- [ ] Mỗi nhánh làm đoạn co lại: không có `lo = mid` khi `mid` làm tròn xuống.
- [ ] Sau vòng lặp có kiểm tra `lo < a.length` trước khi đọc `a[lo]`.
- [ ] Có phần tử trùng thì nói rõ trả vị trí nào; `Arrays.binarySearch` không bảo đảm.
- [ ] Hàm đệ quy có độ sâu tối đa ghi trong comment; sâu theo input thì đã đổi sang vòng lặp.
- [ ] Memoization không gọi đệ quy bên trong `computeIfAbsent`.

**Prompt mẫu:**

```text
Đây là hàm binary search tôi định merge. Đừng sửa vội.
1. Nêu bất biến của lo và hi trước và sau mỗi vòng lặp.
2. Chứng minh vòng lặp luôn dừng: hi - lo giảm ở mọi nhánh.
3. Liệt kê kết quả với: mảng rỗng, [x], [x, x, x], key < a[0], key > a[n-1].
4. Có tràn số khi a.length gần Integer.MAX_VALUE không?
5. Viết property test JUnit so với linear search trên 10.000 mảng ngẫu nhiên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện bắt bug ở biên và chọn cấu trúc tra cứu.

### Bài 1: Duyệt hàm `firstIndexOf` AI viết

AI viết hàm dưới đây, mô tả: "trả vị trí đầu tiên của `key`, O(log n), xử lý được phần tử trùng". Với `[1, 3, 3, 3, 7]` và `key = 3` nó trả 1, đúng. Tìm hai lỗi, nêu test chứng minh, rồi sửa.

```java
static int firstIndexOf(int[] a, int key) {
    int lo = 0, hi = a.length - 1;
    while (lo < hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] < key) lo = mid + 1;
        else hi = mid;
    }
    return a[lo] == key ? lo : -1;
}
```

::::deep[Lời giải Bài 1]
- **Mảng rỗng:** `hi = -1`, vòng lặp không chạy, `a[0]` ném `ArrayIndexOutOfBoundsException: Index 0 out of bounds for length 0`. Test: `firstIndexOf(new int[0], 5)` phải trả `-1`.
- **Tràn số:** `(lo + hi) / 2` thành số âm khi mảng trên ~1 tỷ phần tử. Test khó chạy trong CI (cần mảng 4 GB); thay bằng một test cho riêng hàm tính `mid` với `lo = hi = Integer.MAX_VALUE - 1`.
- Bản sửa dùng nửa mở như `lowerBound` ở mục 4:

```java
static int firstIndexOf(int[] a, int key) {
    int lo = 0, hi = a.length;
    while (lo < hi) {
        int mid = (lo + hi) >>> 1;
        if (a[mid] < key) lo = mid + 1;
        else hi = mid;
    }
    return lo < a.length && a[lo] == key ? lo : -1;
}
// đã chạy trên JDK 21: mảng rỗng -> -1, [1,3,3,3,7] với 3 -> 1, [1,3] với 9 -> -1
```
::::

### Bài 2: Chọn cách tra bậc phí

Bảng phí 12 bậc theo số tiền, gọi 50.000 lần/giây. AI đưa ba phương án: (A) duyệt tuyến tính, (B) `Arrays.binarySearch` trên mảng ngưỡng, (C) `TreeMap.floorEntry(amount)`. Chọn một, nêu lý do và điều kiện làm bạn đổi ý.

::::deep[Lời giải Bài 2]
- 12 phần tử: (A) đủ nhanh và dễ đọc nhất; mảng nhỏ nằm gọn trong cache, linear search thường không chậm hơn binary search. Đo bằng JMH trước khi tối ưu.
- (C) đọc rõ ý nhất ("bậc lớn nhất ≤ amount") và dễ đúng; chọn khi bảng thay đổi lúc chạy hoặc có hàng nghìn bậc.
- (B) nhanh với bảng lớn, cố định, nhưng phải tự giải mã `-(insertionPoint) - 1` thành "bậc trước đó": chỗ dễ lệch một.
- `HashMap` không dùng được: cần khoá gần nhất, không phải khoá đúng.
- Đổi lựa chọn khi: bảng lên hàng chục nghìn bậc (B hoặc C), bảng được sửa trong lúc đọc từ nhiều thread (`ConcurrentSkipListMap` hoặc thay cả mảng bất biến).
::::

### Bài 3: Đọc một sự cố sau khi nâng JDK

Job tính hoa hồng theo cây giới thiệu chạy ổn nhiều năm trên JDK 8. Nâng lên JDK 21, job ném `ConcurrentModificationException`; stack trace lặp hàng trăm dòng `HashMap.computeIfAbsent` xen `Commission.total`. Không ai đổi code. Chẩn đoán, việc làm trong 15 phút, cách sửa gốc?

::::deep[Lời giải Bài 3]
- `total` memo hoá bằng `cache.computeIfAbsent(id, k -> total(con của k))`: hàm mapping gọi đệ quy và sửa chính map đó. Javadoc cấm việc này. Từ JDK 9, `HashMap` phát hiện được và ném `ConcurrentModificationException`; JDK 8 không kiểm, nên lỗi bị che (có thể đã cho kết quả sai mà không ai biết).
- Mình chạy thử Fibonacci memo bằng `computeIfAbsent`: JDK 8 in `fib(30)=832040`, JDK 21 ném `ConcurrentModificationException`.
- 15 phút: chạy lại job trên bản JDK 8 cũ nếu còn, hoặc vá nhanh bằng `get` rồi `put`.
- Sửa gốc: `get` rồi `put` tách rời, hoặc tính từ lá lên gốc bằng vòng lặp (bottom-up). Cây giới thiệu sâu theo dữ liệu, nên bản vòng lặp còn tránh được `StackOverflowError`. Đối chiếu kết quả cũ trên JDK 8 với bản mới để biết dữ liệu cũ có sai không.
::::

::::deep[Bài luyện đệ quy cơ bản và lời giải]
**Bài 1: Bốn bài đệ quy cơ bản**

Đề: dùng đệ quy để (a) in một chuỗi `n` lần, (b) tính `2ⁿ`, (c) tính `xⁿ`, (d) tính tổng `1 + 2 + ... + n`.

**Lời giải Bài 1: code và nhận xét từng ý**
```java
// (a) base case: n <= 0 thì không in gì
static void printTimes(String s, int n) {
    if (n <= 0) return;
    System.out.print(s);
    printTimes(s, n - 1);
}

// (b) 2^n = 2 * 2^(n-1), 2^0 = 1. O(n)
static long powerOfTwo(int n) {
    if (n == 0) return 1;
    return 2 * powerOfTwo(n - 1);
}

// (c) chia đôi số mũ: x^n = (x^(n/2))^2, nhân thêm x nếu n lẻ. O(log n)
static long pow(long x, int n) {
    if (n == 0) return 1;
    long half = pow(x, n / 2);            // chỉ gọi MỘT lần rồi dùng lại
    return (n % 2 == 0) ? half * half : half * half * x;
}

// (d) sum(n) = n + sum(n-1), sum(0) = 0. O(n) thời gian và O(n) stack
static long sumTo(int n) {
    if (n <= 0) return 0;
    return n + sumTo(n - 1);
}
```

- (b) thực tế chỉ cần `1L << n` (đúng với `n` từ 0 đến 62).
- (c) là **lũy thừa nhanh** (exponentiation by squaring): độ sâu chỉ log₂ n. Lỗi hay gặp là `pow(x, n/2) * pow(x, n/2)`: gọi hai lần lại thành O(n). Hỗ trợ `n` âm: trả `1.0 / pow(x, -n)` kiểu `double`, cẩn thận `n = Integer.MIN_VALUE` vì `-n` vẫn âm.
- (d) có công thức đóng `n(n+1)/2`, O(1). Đệ quy với `n = 100.000` có thể gây `StackOverflowError`. Câu hay để nói khi phỏng vấn: "đệ quy để luyện tư duy, production thì dùng công thức hoặc vòng lặp".
::::

::::deep[Bài luyện dãy truy hồi ba số hạng và lời giải]
**Bài 2: Dãy truy hồi ba số hạng, tính f(1000)**

Cho `f(1) = 3`, `f(2) = 7`, `f(3) = 4`, và `f(n) = f(n-1) + f(n-2) + f(n-3)`. Ví dụ `f(4) = 3 + 7 + 4 = 14`. Hỏi `f(1000)`?

**Lời giải Bài 2: phân tích, BigInteger và bản modulo**
- Đệ quy thuần gọi ba nhánh mỗi tầng, ~O(1.84ⁿ) lời gọi: `n = 1000` không bao giờ xong.
- Memoization đưa về O(n); độ sâu 1000 tầng vẫn ổn trên JVM.
- Tốt nhất: vòng lặp giữ ba giá trị gần nhất, O(n) thời gian, O(1) bộ nhớ.
- `f(1000)` có **265 chữ số** (mình đã chạy để kiểm tra), tràn `long` từ rất sớm nên phải dùng `BigInteger`. Nếu đề yêu cầu modulo `10⁹ + 7` thì dùng `long` và lấy dư mỗi bước.

```java
static BigInteger f(int n) {
    if (n < 1) throw new IllegalArgumentException("n must be >= 1");
    BigInteger a = BigInteger.valueOf(3), b = BigInteger.valueOf(7), c = BigInteger.valueOf(4);
    if (n == 1) return a;
    if (n == 2) return b;
    if (n == 3) return c;
    for (int i = 4; i <= n; i++) {
        BigInteger next = a.add(b).add(c);
        a = b; b = c; c = next;
    }
    return c;
}

static long fMod(int n, long mod) {
    long a = 3, b = 7, c = 4;
    if (n == 1) return a;
    if (n == 2) return b;
    if (n == 3) return c;
    for (int i = 4; i <= n; i++) {
        long next = (a + b + c) % mod;   // a, b, c < mod nên tổng không tràn long
        a = b; b = c; c = next;
    }
    return c;
}
// fMod(1000, 1_000_000_007L) = 716358599, khớp với f(1000).mod(10^9 + 7)
```
::::

## Ghi nhớ

- [ ] Viết được bất biến của binary search nửa mở và chứng minh vòng lặp dừng.
- [ ] Nhận ra ba bug kinh điển: `mid` tràn số, lệch một, vòng lặp không co lại.
- [ ] Ước được độ sâu đệ quy; độ sâu theo input thì đổi sang vòng lặp hoặc `ArrayDeque`.
- [ ] Memoization đưa Fibonacci từ hàm mũ về O(n); không gọi đệ quy trong `computeIfAbsent`.
- [ ] Chọn được linear search, binary search, `TreeMap` hay `HashMap` theo cỡ dữ liệu.
- [ ] Mốc tràn: `int` từ `13!` và `F(47)`, `long` tới `20!` và `F(92)`.
- [ ] Duyệt binary search AI viết bằng test biên và property test, theo checklist ở mục 5.

Tham khảo (kiểm tháng 11/2026): [`java` man page JDK 25, `-Xss`](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html), [`HashMap.computeIfAbsent` Javadoc](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html#computeIfAbsent(K,java.util.function.Function)), [Joshua Bloch: Nearly All Binary Searches and Mergesorts are Broken (2006)](https://research.google/blog/extra-extra-read-all-about-it-nearly-all-binary-searches-and-mergesorts-are-broken/), [JDK-5045582](https://bugs.openjdk.org/browse/JDK-5045582), [JDK-6924259: bỏ `offset`/`count` của `String` (7u6)](https://mail.openjdk.org/pipermail/jdk7u-dev/2012-May/003132.html).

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

