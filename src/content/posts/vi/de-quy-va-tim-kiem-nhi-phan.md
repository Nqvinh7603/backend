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

Phần 2 của cụm bài thuật toán gồm ba chủ đề đi liền với nhau:

1. **Đệ quy**: cách nghĩ theo base case và quan hệ truy hồi, chuyện gì xảy ra trên call stack của JVM, và memoization.
2. **Tìm kiếm**: tuyến tính và nhị phân, cùng bug tràn số kinh điển ở `mid` và cách JDK báo vị trí cần chèn.
3. Vài bài thông dụng hay gặp khi phỏng vấn: số nguyên tố, Fibonacci, chuỗi đối xứng.

Nên đọc [phần 1](/posts/thuat-toan-co-ban) trước để quen với Big-O. Đệ quy ở đây là nền cho merge sort và quick sort ở [phần 3](/posts/thuat-toan-co-ban-phan-2).

## 1. Đệ quy

### 1.1. Khái niệm

Đệ quy (recursion) là khi một hàm **gọi lại chính nó** với đầu vào nhỏ hơn. Quá trình tiếp tục cho tới khi gặp trường hợp đủ đơn giản để trả lời ngay, sau đó các kết quả được **gộp ngược lên** thành đáp án cuối cùng.

Một hàm đệ quy đúng cần hai thứ:

1. **Base case (trường hợp cơ sở):** trường hợp nhỏ nhất có đáp án ngay, không cần gọi tiếp. Đây là điều kiện dừng.
2. **Quan hệ truy hồi (recurrence):** cách biểu diễn bài toán qua các bài toán con **nhỏ hơn**, mỗi lần gọi phải tiến **gần hơn** tới base case. Nếu không, đệ quy sẽ vô hạn.

### 1.2. Các bước giải một bài bằng đệ quy

1. **Định nghĩa hàm** `f`: nhận gì, trả về gì.
2. **Xác định base case.**
3. **Xác định quan hệ truy hồi**: chia bài toán thành các bài con gần base case hơn.
4. **Kết hợp** kết quả bài con thành kết quả bài lớn.

### 1.3. Case study: giai thừa

Định nghĩa: `0! = 1`, và `n! = n · (n-1)!` với `n > 0`.

- Hàm: `factorial(n)` trả về `n!`.
- Base case: `n == 0` thì trả 1.
- Truy hồi: `factorial(n) = n * factorial(n - 1)`. Bài con giống hệt bài gốc, chỉ khác tham số nhỏ hơn.

```java
static long factorial(int n) {
    if (n < 0) throw new IllegalArgumentException("n must be >= 0");
    if (n == 0) return 1;                 // base case
    return n * factorial(n - 1);          // recurrence
}
```

Dùng `long` vì `int` tràn ngay từ `13!`; `long` cũng chỉ chứa được tới `20!`. Lớn hơn thì cần `BigInteger`.

Triển khai `factorial(4)`:

```
factorial(4) = 4 * factorial(3)
             = 4 * 3 * factorial(2)
             = 4 * 3 * 2 * factorial(1)
             = 4 * 3 * 2 * 1 * factorial(0)   <- base case
             = 4 * 3 * 2 * 1 * 1
             = 24
```

Trên JVM, mỗi lần gọi tạo ra một **stack frame** mới chứa tham số, biến cục bộ và địa chỉ trả về. Các frame chồng lên nhau cho tới base case rồi lần lượt bị gỡ ra:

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

### 1.4. Đặc điểm của đệ quy

Mọi hàm đệ quy đều có:

- Câu lệnh rẽ nhánh (`if-else` hoặc `switch`) để tách base case và trường hợp đệ quy.
- Một hoặc nhiều base case để dừng.
- Mỗi lời gọi làm bài toán **nhỏ đi**, tiến dần tới base case.

:::tradeoff[Đệ quy vs vòng lặp]{level=junior}
**Ưu điểm của đệ quy:** code ngắn, dễ đọc khi bài toán có cấu trúc đệ quy tự nhiên (cây, chia để trị, quay lui), giải được bài phức tạp bằng cách chia nhỏ.

**Nhược điểm của đệ quy:** có thể chậm (overhead gọi hàm, tính lặp), có thể khó theo dõi, dễ đệ quy vô hạn nếu sai base case, và **tốn bộ nhớ stack**: độ sâu `d` tốn O(d) bộ nhớ.

Quy tắc chung trong Java: đệ quy ổn khi độ sâu là O(log n) hoặc nhỏ và có giới hạn; khi độ sâu tăng tuyến tính theo đầu vào thì dùng vòng lặp.
:::

### 1.5. Đệ quy và call stack trong JVM (góc nhìn senior)

:::pitfall[Đệ quy sâu làm tràn stack của JVM, và Java không có tail-call optimization]{level=senior}
- Mỗi thread có một stack có kích thước cố định, chỉnh bằng `-Xss` (ví dụ `-Xss1m`), mặc định khoảng 1 MB trên Linux 64-bit. Đệ quy quá sâu thì ném **`StackOverflowError`**. Đây là một `Error`, không phải `Exception`, và không nên bắt để "chữa cháy".
- Số tầng tối đa phụ thuộc kích thước frame (bao nhiêu tham số, biến cục bộ, code đã JIT hay chưa). Mình thử một hàm đệ quy rỗng với cấu hình mặc định thì nổ ở khoảng 20.000 tầng. Vì vậy đệ quy theo độ sâu `n` với `n = 10⁵` (ví dụ duyệt linked list dài, DFS trên đồ thị dạng đường thẳng) là **không an toàn** trong Java.
- **Java không có tail-call optimization.** Viết đệ quy đuôi (`return f(n - 1, acc)`) vẫn tốn một frame mỗi tầng. Muốn an toàn thì chuyển sang **vòng lặp** hoặc dùng **stack tự quản lý** (`ArrayDeque`) trên heap.
- Có thể chạy trong một `Thread` tạo riêng với stack lớn hơn (`new Thread(null, task, "deep", 512L * 1024 * 1024)`), nhưng đó là cách vá, không phải thiết kế tốt.
- Đệ quy có độ sâu O(log n) (binary search, merge sort, quick sort cài đúng cách) thì hoàn toàn an toàn: `n = 10⁹` cũng chỉ khoảng 30 tầng.
:::

### 1.6. Đệ quy có nhớ (memoization)

:::tradeoff[Memoization: đổi bộ nhớ lấy thời gian]{level=mid}
Một số bài đệ quy gọi **cùng một bài con nhiều lần**. Memoization lưu kết quả của từng bài con vào bảng (map hoặc mảng) và trả về ngay ở lần gọi sau.

- Tiết kiệm thời gian vì không tính lại.
- Giảm độ phức tạp, thường từ hàm mũ xuống đa thức. Đổi lại tốn thêm bộ nhớ để lưu.

Đây chính là **quy hoạch động top-down**. Viết vòng lặp từ bài nhỏ lên bài lớn là quy hoạch động **bottom-up**. Ví dụ cụ thể là Fibonacci (phần 3.2): đệ quy ngây thơ O(2ⁿ), có nhớ thì O(n) thời gian và O(n) bộ nhớ, còn vòng lặp bottom-up chỉ giữ hai giá trị gần nhất nên bộ nhớ O(1).
:::

:::pitfall[`HashMap.computeIfAbsent` ném `ConcurrentModificationException` khi memo hoá đệ quy]{level=mid}
Một lưu ý khi dùng `HashMap.computeIfAbsent` để memo hoá hàm đệ quy: từ Java 9, nếu hàm bên trong lại sửa chính map đó (lời gọi đệ quy sẽ làm vậy) thì `HashMap` ném `ConcurrentModificationException`. Nên dùng `get` rồi `put` như ví dụ `fibMemo` ở phần 3.2, hoặc dùng mảng.
:::

### 1.7. Live coding: Fibonacci và tam giác Pascal

Slide đề xuất hai bài LeetCode để luyện tay.

**Bài "Fibonacci Number":** cho `n`, trả về số Fibonacci thứ `n` (`F(0) = 0`, `F(1) = 1`). Lời giải ở phần 3.2.

**Bài "Pascal's Triangle":** cho `numRows`, sinh ra `numRows` hàng đầu của tam giác Pascal. Mỗi hàng bắt đầu và kết thúc bằng 1, mỗi số ở giữa bằng tổng hai số ngay phía trên nó.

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

Phiên bản đệ quy cho một hàng: base case là hàng 0 = `[1]`, hàng `r` tính từ hàng `r - 1`.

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

Cả hai đều O(numRows²), đúng bằng số phần tử phải sinh ra.

## 2. Tìm kiếm trong mảng

### 2.1. Tìm kiếm tuyến tính (linear search)

So sánh khoá cần tìm lần lượt với từng phần tử. Khớp thì trả về index, hết mảng mà không khớp thì trả về `-1`.

```java
static int linearSearch(int[] a, int key) {
    for (int i = 0; i < a.length; i++)
        if (a[i] == key) return i;
    return -1;
}
```

:::tradeoff[Tìm kiếm tuyến tính vs nhị phân]{level=mid}
- Linear search là O(n), không cần mảng được sắp xếp, chạy được trên mọi cấu trúc duyệt tuần tự được (kể cả linked list).
- Binary search là O(log n) nhưng cần dữ liệu đã sắp xếp và truy cập ngẫu nhiên O(1).
- Với mảng nhỏ (vài chục phần tử), linear search thường **nhanh hơn** binary search vì truy cập tuần tự, thân thiện cache, và CPU đoán nhánh dễ hơn.
:::

### 2.2. Tìm kiếm nhị phân (binary search)

**Điều kiện:** mảng **đã được sắp xếp**. Giả sử tăng dần, so `key` với phần tử ở giữa:

- `key` nhỏ hơn: chỉ cần tìm tiếp ở **nửa trái**.
- `key` bằng: tìm thấy, dừng.
- `key` lớn hơn: chỉ cần tìm tiếp ở **nửa phải**.

Dùng ba biến: `low` (đầu đoạn đang xét), `high` (cuối đoạn), `mid` (giữa đoạn). Mỗi bước đoạn tìm kiếm co lại một nửa, nên **O(log n)**: một triệu phần tử chỉ cần khoảng 20 lần so sánh.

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

**Ví dụ chạy tay** (ví dụ trong slide): tìm `key = 11` trong mảng 13 phần tử đã sắp xếp `[2, 4, 7, 10, 11, 45, 50, 59, 60, 66, 69, 70, 79]`.

| Bước | low | high | mid | a[mid] | Quyết định |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 | 12 | 6 | 50 | 50 > 11, bỏ nửa phải: `high = 5` |
| 2 | 0 | 5 | 2 | 7 | 7 < 11, bỏ nửa trái: `low = 3` |
| 3 | 3 | 5 | 4 | 11 | bằng, trả về index **4** |

Chỉ 3 lần so sánh, trong khi tìm kiếm tuyến tính phải so 5 lần (index 0 tới 4). Với 13 phần tử thì chênh lệch nhỏ, nhưng số bước của binary search là ⌊log₂ n⌋ + 1: 13 phần tử tối đa 4 bước, một triệu phần tử tối đa 20 bước.

Bản **đệ quy**:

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

Bản **vòng lặp** (nên dùng trong thực tế, không tốn stack):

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

:::pitfall[`mid = (low + high) / 2` bị tràn số trong binary search trên mảng rất lớn]{level=mid}
**Bug kinh điển: `mid = (low + high) / 2`** trong binary search. Cả hai bản slide đều viết như vậy. Khi `low + high` vượt `Integer.MAX_VALUE` (mảng trên khoảng 1 tỷ phần tử), tổng bị tràn thành số âm và ném `ArrayIndexOutOfBoundsException`. Chính `Arrays.binarySearch` của JDK từng dính bug này suốt nhiều năm, tới năm 2006 mới được phát hiện và sửa. Hai cách đúng:

- `low + (high - low) / 2`
- `(low + high) >>> 1` (dịch phải không dấu, coi tổng bị tràn như một số không dấu 32 bit)
:::

**Những điều cần biết về thư viện chuẩn:**

- `Arrays.binarySearch(a, key)` và `Collections.binarySearch(list, key)` trả về index nếu tìm thấy, ngược lại trả về `-(insertionPoint) - 1`. Nhờ vậy biết luôn chỗ cần chèn để giữ mảng có thứ tự.
- Nếu có **phần tử trùng**, JDK không đảm bảo trả về vị trí nào trong số đó. Cần vị trí đầu tiên thì tự viết **lower bound**:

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

- `Collections.binarySearch` trên `LinkedList` vẫn đúng, nhưng phải duyệt list để tới `mid` nên mất O(n), không còn O(log n).

:::til[Binary search áp dụng cho mọi hàm đơn điệu, không chỉ mảng]{level=mid}
Binary search không chỉ dùng cho mảng: nó áp dụng cho mọi **hàm đơn điệu**, ví dụ "tìm capacity nhỏ nhất để xử lý kịp trong T giây", hoặc `git bisect` để tìm commit gây lỗi. Index B-tree trong database cũng dựa trên ý tưởng chia khoảng tương tự.
:::

## 3. Một số thuật toán thông dụng

### 3.1. Kiểm tra số nguyên tố

Số nguyên tố là số tự nhiên lớn hơn 1, chỉ chia hết cho 1 và chính nó.

Slide thử chia cho mọi `i` từ 2 tới `n - 1`, tức O(n). Chỉ cần thử tới **√n**: nếu `n = a · b` với `a ≤ b` thì `a ≤ √n`. Bỏ thêm các số chẵn thì nhanh gấp đôi nữa.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int i = 3; (long) i * i <= n; i += 2)   // ép long để i*i không tràn
        if (n % i == 0) return false;
    return true;
}
```

Độ phức tạp **O(√n)**. Với `n = 2.147.483.647` (số nguyên tố lớn nhất vừa `int`), cách của slide cần khoảng 2 tỷ phép chia, còn cách này chỉ khoảng 23 nghìn. Cần kiểm tra nhiều số trong một khoảng thì dùng **sàng Eratosthenes**, O(n log log n).

### 3.2. Số Fibonacci thứ n

`F(0) = 0`, `F(1) = 1`, `F(n) = F(n-1) + F(n-2)`.

**Đệ quy ngây thơ:** dịch thẳng từ định nghĩa, nhưng rất chậm.

```java
static long fibNaive(int n) {
    if (n <= 1) return n;
    return fibNaive(n - 1) + fibNaive(n - 2);
}
```

Cây lời gọi cho thấy `F(3)`, `F(2)`... bị tính đi tính lại:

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

Số lời gọi tăng theo hàm mũ, khoảng **O(1.618ⁿ)** (thường nói gọn là O(2ⁿ)). `fibNaive(50)` chạy hàng phút.

**Đệ quy có nhớ:** mỗi `F(k)` chỉ tính một lần, O(n) thời gian, O(n) bộ nhớ.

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
**Fibonacci bằng vòng lặp:** slide dùng một mảng `f[0..n]`. Mảng đó có bug: với `n = 0`, `new int[1]` rồi gán `f[1] = 1` sẽ ném `ArrayIndexOutOfBoundsException`. Thực ra chỉ cần nhớ hai giá trị gần nhất, nên bộ nhớ chỉ còn O(1):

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
**Lưu ý tràn số:** `int` chỉ chứa được tới số Fibonacci `F(46) = 1.836.311.903`; `F(47)` đã tràn. `long` chứa được tới `F(92)`. Lớn hơn thì dùng `BigInteger` hoặc đề bài sẽ yêu cầu lấy modulo (thường là `10⁹ + 7`). Java **không báo lỗi** khi tràn số nguyên, chỉ âm thầm quay vòng; muốn bị báo thì dùng `Math.addExact`.
:::

Có cả cách O(log n) bằng lũy thừa ma trận hoặc công thức "fast doubling", hay được hỏi ở vòng khó.

### 3.3. Kiểm tra chuỗi đối xứng (palindrome)

Chuỗi đối xứng đọc xuôi hay ngược đều như nhau, ví dụ `"radar"`, `"level"`.

:::pitfall[Kiểm tra palindrome đệ quy bằng `substring` với base case `len == 1` bị lỗi và tốn O(n²)]{level=junior}
Bản đệ quy kiểm tra chuỗi đối xứng của slide so ký tự đầu với ký tự cuối, rồi gọi đệ quy trên `substring(1, len - 1)`. **Hai bug:**

1. Base case chỉ có `len == 1`. Chuỗi độ dài **chẵn** như `"abba"` rút gọn thành `"bb"` rồi thành `""`, lúc đó `charAt(0)` ném `StringIndexOutOfBoundsException`. Chuỗi rỗng truyền vào ngay từ đầu cũng lỗi tương tự. Base case đúng là `len <= 1`.
2. Mỗi tầng gọi `substring` để tạo chuỗi mới, tốn O(n) để copy (từ Java 7u6, `substring` copy dữ liệu chứ không dùng chung mảng nữa). Tổng cộng thành **O(n²)** thời gian và bộ nhớ.

Cách sửa: truyền hai chỉ số `i`, `j` thay vì cắt chuỗi, dừng khi `i >= j`.
:::

Bản sửa truyền hai chỉ số thay vì cắt chuỗi:

```java
static boolean isPalindrome(String s, int i, int j) {
    if (i >= j) return true;                     // đã gặp nhau: chuỗi rỗng hoặc 1 ký tự
    if (s.charAt(i) != s.charAt(j)) return false;
    return isPalindrome(s, i + 1, j - 1);
}
// gọi: isPalindrome(s, 0, s.length() - 1)
```

Bản vòng lặp của slide duyệt **toàn bộ** chuỗi, nên so mỗi cặp hai lần. Chỉ cần đi tới giữa:

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--)
        if (s.charAt(i) != s.charAt(j)) return false;
    return true;
}
```

O(n) thời gian, O(1) bộ nhớ. Bản đệ quy cũng O(n) thời gian nhưng tốn O(n) stack, nên chuỗi dài vài trăm nghìn ký tự có thể gây `StackOverflowError`. Phỏng vấn hay hỏi thêm biến thể: bỏ qua ký tự không phải chữ/số và không phân biệt hoa thường.

## Xem minh hoạ trực quan

Animation từng bước (từ sách của Y. Daniel Liang), thử nhập key có và không có trong mảng:

- Linear search: <https://liveexample.pearsoncmg.com/dsanimation13ejava/LinearSearcheBook.html>
- Binary search: <https://liveexample.pearsoncmg.com/dsanimation13ejava/BinarySearcheBook.html>

## Bài tập

### Bài 1: Bốn bài đệ quy cơ bản

Đề: dùng đệ quy để (a) in một chuỗi `n` lần, (b) tính `2ⁿ`, (c) tính `xⁿ`, (d) tính tổng `1 + 2 + ... + n`.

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

Giải thích:

- (b) trong thực tế chỉ cần `1L << n` (đúng với `n` từ 0 đến 62).
- (c) là **lũy thừa nhanh** (exponentiation by squaring): độ sâu đệ quy chỉ log₂ n. Lỗi hay gặp là viết `pow(x, n/2) * pow(x, n/2)`, gọi hai lần thì lại thành O(n). Muốn hỗ trợ `n` âm thì trả về `1.0 / pow(x, -n)` với kiểu `double`, cẩn thận `n = Integer.MIN_VALUE` vì `-n` vẫn âm.
- (d) có công thức đóng `n(n+1)/2`, O(1). Dùng đệ quy với `n = 100.000` có thể gây `StackOverflowError`. Đây là ví dụ tốt để nói trong phỏng vấn: "đệ quy để luyện tư duy, còn production thì dùng công thức hoặc vòng lặp".

### Bài 2: Dãy truy hồi ba số hạng, tính f(1000)

Bài trên bảng trắng của khoá: `f(1) = 3`, `f(2) = 7`, `f(3) = 4`, và `f(n) = f(n-1) + f(n-2) + f(n-3)`. Ví dụ `f(4) = 3 + 7 + 4 = 14`. Hỏi `f(1000)`?

**Phân tích:**

- Đệ quy ngây thơ gọi ba nhánh mỗi tầng, khoảng O(1.84ⁿ) lời gọi. Với `n = 1000` thì không bao giờ chạy xong.
- Memoization đưa về O(n), nhưng độ sâu đệ quy 1000 tầng vẫn ổn trên JVM.
- Cách tốt nhất: vòng lặp giữ ba giá trị gần nhất, O(n) thời gian, O(1) bộ nhớ.
- `f(1000)` có **265 chữ số** (mình đã chạy để kiểm tra), tràn `long` từ rất sớm, nên phải dùng `BigInteger`. Nếu đề yêu cầu modulo `10⁹ + 7` thì dùng `long` và lấy dư ở mỗi bước.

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

## Câu hỏi phỏng vấn

### Junior

:::interview[Base case trong đệ quy là gì? Thiếu nó thì sao?]{level=junior}
Là trường hợp nhỏ nhất trả lời ngay, không gọi đệ quy tiếp. Thiếu base case, hoặc lời gọi không tiến gần tới nó, thì đệ quy vô hạn cho tới khi stack đầy và JVM ném `StackOverflowError`.
:::

:::interview[Điều kiện để dùng tìm kiếm nhị phân là gì?]{level=junior}
Dữ liệu phải được sắp xếp (hoặc tổng quát hơn: điều kiện đang xét phải đơn điệu) và truy cập ngẫu nhiên được với O(1). Trên linked list, binary search mất lợi thế vì tới phần tử giữa đã tốn O(n).
:::

### Mid

:::interview[Fibonacci đệ quy ngây thơ có độ phức tạp bao nhiêu? Cải thiện thế nào?]{level=mid}
Khoảng O(φⁿ) với φ ≈ 1.618 (thường nói O(2ⁿ)) vì các bài con bị tính lặp lại. Memoization hoặc quy hoạch động bottom-up đưa về O(n) thời gian; giữ hai biến thì bộ nhớ còn O(1). Lũy thừa ma trận / fast doubling cho O(log n).
:::

:::interview[Lỗi gì trong `mid = (low + high) / 2`?]{level=mid}
Tràn số nguyên khi `low + high > Integer.MAX_VALUE`, ra index âm. Sửa bằng `low + (high - low) / 2` hoặc `(low + high) >>> 1`. JDK từng có đúng bug này trong `Arrays.binarySearch`.
:::

:::interview[Space complexity của hàm đệ quy được tính thế nào?]{level=mid}
Ngoài bộ nhớ phụ cấp phát rõ ràng còn phải tính độ sâu call stack: độ sâu `d` tốn O(d) bộ nhớ. `factorial(n)` đệ quy là O(n) space dù không tạo mảng nào; binary search đệ quy là O(log n); bản vòng lặp là O(1).
:::

:::interview[`Arrays.binarySearch` trả về gì khi không tìm thấy?]{level=mid}
`-(insertionPoint) - 1`, với insertionPoint là vị trí cần chèn để giữ mảng có thứ tự. Luôn âm khi không tìm thấy, kể cả khi insertionPoint = 0, nên kiểm tra `>= 0` để biết có tìm thấy không. Khi có phần tử trùng, không đảm bảo trả về vị trí nào.
:::

### Senior

:::interview[Java có tối ưu tail call không? Hệ quả với code đệ quy?]{level=senior}
Không. JVM giữ đầy đủ stack frame (một phần vì stack trace và mô hình bảo mật), nên đệ quy đuôi vẫn tốn O(n) stack. Đệ quy có độ sâu tuyến tính theo dữ liệu đầu vào (danh sách dài, cây suy biến, DFS trên đồ thị lớn) có thể `StackOverflowError` ở production; nên chuyển sang vòng lặp hoặc dùng `ArrayDeque` làm stack trên heap. `-Xss` chỉ là cách vá.
:::

:::interview[Bắt StackOverflowError để xử lý tiếp có ổn không?]{level=senior}
Nói chung là không. Đây là một `Error`, báo hiệu trạng thái mà ứng dụng không nên cố phục hồi; khi bắt được thì stack đã gần cạn, các thao tác trong `catch` (log, cấp phát) có thể lỗi tiếp, và các invariant (lock, trạng thái nửa chừng) có thể đã hỏng. Cách đúng là giới hạn độ sâu đầu vào hoặc viết lại không dùng đệ quy.
:::

:::interview[Có một API phải kiểm tra rất nhiều số có phải nguyên tố không. Bạn thiết kế thế nào?]{level=senior}
Tuỳ phạm vi. Số nhỏ (≤ 10⁷) và gọi nhiều lần: dựng sàng Eratosthenes một lần khi khởi động (bitset ~1,25 MB), mỗi truy vấn O(1). Số lớn tới 64 bit: dùng Miller-Rabin tất định với bộ base cố định, hoặc `BigInteger.isProbablePrime`. Thử chia tới √n chỉ hợp với số ít và nhỏ. Nói rõ trade-off giữa bộ nhớ, thời gian khởi động và độ trễ mỗi request.
:::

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

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
