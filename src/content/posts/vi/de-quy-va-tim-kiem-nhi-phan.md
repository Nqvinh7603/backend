---
title: "Đệ quy, tìm kiếm nhị phân và các thuật toán thông dụng"
description: "Hàm tìm kiếm nhị phân trong JDK từng mang một lỗi suốt khoảng chín năm. Bài này viết lại hàm đó cho chắc, chỉ ra những chỗ hay lệch, và nói lúc nào đệ quy trong Java nên đổi thành vòng lặp."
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
Tìm kiếm nhị phân ít khi sai ở ý tưởng, nó sai ở biên. Trước khi viết vòng lặp, hãy nói ra điều gì luôn đúng về đoạn `[lo, hi)` và chắc rằng mỗi vòng đoạn đó ngắn lại. Đệ quy cũng có biên của nó là độ sâu: vài chục tầng thì yên tâm, còn sâu theo dữ liệu người dùng thì dùng vòng lặp.
:::

::::sheet
### Base case của hàm đệ quy
Hàm đệ quy gọi lại chính nó với đầu vào nhỏ hơn. Hàm phải có **base case** để dừng, và mỗi lần gọi phải tiến gần base case hơn.

```java
static long factorial(int n) {
  if (n == 0) return 1;          // base case
  return n * factorial(n - 1);   // truy hồi
}
```

### Độ sâu đệ quy và call stack
Mỗi lời gọi chưa xong chiếm một **stack frame**. Java không tối ưu tail call, và stack mặc định 1–2 MB thường tràn ở vài chục nghìn tầng.

| Độ sâu | Trong Java |
| --- | --- |
| O(log n), như binary search, merge sort | An toàn, 10⁹ phần tử chỉ ~30 tầng |
| O(n), như linked list dài, DFS trên cây lệch | Dùng vòng lặp hoặc `ArrayDeque` |

### Memoization cho Fibonacci
Khi đệ quy tính một bài toán con nhiều lần, **memoization** lưu kết quả để lần sau trả về ngay. Cách này tốn thêm bộ nhớ nhưng giảm Fibonacci từ O(2ⁿ) xuống O(n).

```mermaid
flowchart TD
  F5["F(5)"] --> F4["F(4)"]
  F5 --> F3a["F(3)"]
  F4 --> F3b["F(3) tính lại"]
  F4 --> F2a["F(2)"]
  F3a --> F2b["F(2) tính lại"]
```

### Binary search trên mảng đã sắp xếp
Mỗi bước so sánh với phần tử giữa rồi bỏ đi một nửa, nên độ phức tạp là **O(log n)**. Một triệu phần tử chỉ cần khoảng 20 bước.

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

### Số nguyên tố, Fibonacci và palindrome
Viết thẳng theo định nghĩa thường chậm, nên dùng các cách sau.

- Số nguyên tố thì thử chia tới √n, bỏ qua số chẵn
- Fibonacci dùng vòng lặp hai biến, O(n), bộ nhớ O(1)
- Palindrome dùng hai con trỏ đi từ hai đầu vào giữa
- Sàng Eratosthenes tìm mọi số nguyên tố trong một khoảng

### Ghi nhớ
- Với mảng nhỏ, linear search có khi nhanh hơn binary search.
- `int` tràn từ `13!` và `F(47)`, `long` chứa được tới `20!` và `F(92)`.
- Java không báo khi tràn số, dùng `Math.addExact` để có exception.
- Binary search dùng được cho mọi điều kiện đơn điệu.
### Điểm phỏng vấn
- Vì sao đệ quy sâu nguy hiểm trong Java? → Sâu vài chục nghìn tầng là tràn stack.
- Lỗi nổi tiếng của binary search là gì? → `(low + high) / 2` tràn số với mảng rất lớn.
- Làm Fibonacci nhanh hơn thế nào? → Dùng memoization hoặc vòng lặp để còn O(n).
### Lỗi thường gặp
- Bắt `StackOverflowError` để chạy tiếp thay vì đổi sang vòng lặp.
- Palindrome đệ quy chỉ có base case `len == 1` thì lỗi với chuỗi độ dài chẵn.
- Gọi đệ quy trong `HashMap.computeIfAbsent` gây `ConcurrentModificationException`.
::::

Năm 2006, Joshua Bloch, người viết hàm tìm kiếm nhị phân cho JDK, [kể rằng hàm đó có lỗi](https://research.google/blog/extra-extra-read-all-about-it-nearly-all-binary-searches-and-mergesorts-are-broken/) suốt khoảng chín năm. Dòng sai là `int mid = (low + high) / 2`: mảng từ khoảng một tỉ phần tử (2³⁰) thì tổng có thể vượt `Integer.MAX_VALUE`, tràn thành số âm, và Java ném `ArrayIndexOutOfBoundsException`. Mảng lớn vậy hiếm gặp, nhưng các lỗi khác của hàm này thì gặp thường xuyên.

## Viết hàm lowerBound dựa trên bất biến của đoạn [lo, hi)

**Viết ra điều luôn đúng về đoạn `[lo, hi)` trước khi viết `while`, rồi mỗi nhánh chỉ cần giữ cho điều đó đúng.**

Để tìm vị trí đầu tiên có giá trị từ `key` trở lên, bất biến (invariant, điều luôn đúng) là: trước `lo` đều nhỏ hơn `key`, từ `hi` trở đi đều lớn hơn hoặc bằng `key`.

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

| Dòng | Vì sao giữ được bất biến |
| --- | --- |
| `lo = 0`, `hi = a.length` | Hai phía đều rỗng |
| `lo = mid + 1` | `a[mid]` nhỏ hơn `key`, thuộc phía trước |
| `hi = mid` | `a[mid]` có thể là đáp án |

```mermaid
flowchart TD
  S["lo = 0, hi = n"] --> C{"lo < hi?"}
  C -- "không" --> D["trả lo: vị trí đầu tiên a[i] >= key"]
  C -- "có" --> M["mid = lo + (hi - lo) / 2"]
  M --> Q{"a[mid] < key?"}
  Q -- "có" --> L["lo = mid + 1"] --> C
  Q -- "không" --> H["hi = mid"] --> C
```

`>>> 1` coi tổng như số không dấu nên không bị lỗi của năm 2006. Viết `lo + (hi - lo) / 2` cũng được.

## Lỗi biên, lặp vô hạn và giá trị trùng trong binary search

**Binary search hay sai ở ba chỗ: trộn hai cách ghi đoạn, đoạn không ngắn lại, và giá trị trùng nhau.**

| Lỗi | Hậu quả | Cách đúng |
| --- | --- | --- |
| Trộn hai cách ghi đoạn | Bỏ sót phần tử cuối hoặc đọc ra ngoài mảng | `hi = a.length` đi với `lo < hi`, `hi = a.length - 1` đi với `lo <= hi` |
| Gán `lo = mid` khi `mid` làm tròn xuống trúng `lo` | Lặp mãi, chiếm hết một core CPU | Mỗi vòng đoạn phải ngắn lại |
| Có giá trị trùng | `Arrays.binarySearch` không hứa trả vị trí nào | Cần vị trí đầu tiên thì tự viết như trên |

Để kiểm tra, so kết quả với một vòng `for` tuần tự trên 10.000 mảng ngẫu nhiên, có cả mảng rỗng và mảng toàn số giống nhau.

## Binary search trên khoảng giá trị thay cho mảng

**Binary search dùng được cho mọi bài toán mà câu trả lời đổi từ "chưa được" sang "được" đúng một lần.**

Ví dụ tìm tải trọng xe nhỏ nhất để giao hết hàng trong 5 ngày: đã kịp ở một mức thì lớn hơn vẫn kịp. Từ 1 tới 1 tỉ chỉ cần khoảng 30 lần thử.

## Đệ quy quá sâu gây StackOverflowError

**Độ sâu do thuật toán quyết định thì giữ đệ quy, do dữ liệu quyết định thì đổi sang vòng lặp.**

| Hàm | Độ sâu | Nên dùng |
| --- | --- | --- |
| Chia đôi đầu vào mỗi bước, như binary search | Khoảng 30 tầng | Đệ quy |
| Đi dọc danh sách, hay cây comment do người dùng tạo | Có thể tới 100.000 tầng | Vòng lặp với `ArrayDeque`, xem [bài thực hành đệ quy](https://steelreed.com/posts/bai-tap-de-quy-va-sap-xep/) |

Mỗi lời gọi chưa xong chiếm một khoảng trên stack, và Java không tối ưu lời gọi đệ quy cuối hàm (tail call). Với stack mặc định, sâu vài chục nghìn tầng là lỗi. Đừng bắt lỗi để chạy tiếp, vì không biết hàm đã dừng ở đâu.

## Bài tập

### Bài 1: Sửa hàm `lastAtMost` bị lặp vô hạn

AI ghi "tìm vị trí cuối cùng có giá trị ≤ key, O(log n), đã test với `[1, 3, 5]`". Đưa vào `[1, 3]` với `key = 3` thì hàm treo. Tìm mọi lỗi, nêu test cho từng lỗi, rồi sửa.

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
1. Đoạn không ngắn lại. `lo = 0, hi = 1` thì `mid = 0`, `a[0] <= 3` nên `lo` vẫn là 0, mãi mãi. Sửa bằng cách làm tròn lên: `mid = (lo + hi + 1) >>> 1`. Hoặc viết `upperBound` (vị trí đầu tiên lớn hơn `key`) theo kiểu nửa mở rồi trừ 1.
2. `(lo + hi) / 2` tràn số với mảng từ khoảng một tỉ phần tử.
3. Mảng rỗng, hoặc mọi phần tử đều lớn hơn `key`, thì hàm vẫn trả 0. Người gọi hiểu là phần tử 0 thoả điều kiện. Phải trả -1.

Test: `[1, 3]` với key 3, `[]` với key 5, `[4, 6]` với key 1. Cho test đầu một giới hạn thời gian, vì lỗi của nó là treo. Thêm một test so với cách tìm tuần tự trên mảng ngẫu nhiên.
::::

### Bài 2: Chọn cấu trúc dữ liệu để tra giá theo cân nặng

Bảng giá ship có 2.000 bậc (0 g, 500 g, 1.000 g…). Cần giá của bậc lớn nhất không vượt cân nặng của gói hàng, 5.000 lần mỗi giây, bảng đổi vài lần một tháng. AI đưa ba cách: (A) `HashMap<Integer, Price>` theo cân nặng; (B) mảng đã sắp và tìm kiếm nhị phân; (C) `TreeMap.floorEntry`. Bạn chọn cách nào?

::::deep[Lời giải Bài 2]
(A) bị loại, vì `HashMap` chỉ tra được đúng khoá. Muốn dùng nó thì phải biết trước gói 730 g thuộc bậc 500 g, mà đó chính là câu đang hỏi.

(B) và (C) đều đúng và đều O(log n). Mình chọn (C) trước, vì `floorEntry` có sẵn, đọc là hiểu, và 5.000 lần tra mỗi giây trên 2.000 bậc tốn rất ít CPU. Bảng đổi thì dựng một `TreeMap` mới rồi thay tham chiếu `volatile`, nên các thread đọc không cần khoá.

Đổi sang (B) khi đo thấy chỗ này thật sự chiếm thời gian. Mảng nằm liền nhau trong bộ nhớ nên nhanh hơn cây dù cùng Big-O.
::::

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
