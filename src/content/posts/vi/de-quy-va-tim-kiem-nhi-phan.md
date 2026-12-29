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

Năm 2006, Joshua Bloch, người viết hàm tìm kiếm nhị phân cho JDK, kể rằng hàm đó có lỗi. Lỗi tồn tại khoảng chín năm trước khi làm hỏng chương trình của một người dùng. Dòng sai trông thế này: `int mid = (low + high) / 2`.

Với mảng nhỏ thì không sao. Mảng có từ khoảng một tỉ phần tử (2³⁰) trở lên thì `low + high` có thể vượt `Integer.MAX_VALUE`, tổng bị tràn thành số âm, `mid` cũng âm, và Java ném `ArrayIndexOutOfBoundsException`. [Bài viết của ông](https://research.google/blog/extra-extra-read-all-about-it-nearly-all-binary-searches-and-mergesorts-are-broken/) còn đáng đọc vì một lý do khác: hàm chỉ mười dòng, ai cũng nghĩ mình viết được, mà người giỏi vẫn viết sai. Mảng một tỉ phần tử thì hiếm gặp, nhưng những lỗi khác của hàm này thì gặp thường xuyên.

## Viết hàm lowerBound dựa trên bất biến của đoạn [lo, hi)

Bài toán hay cần nhất là tìm vị trí đầu tiên có giá trị từ `key` trở lên. Trước khi gõ `while`, mình viết ra giấy một câu: mọi thứ trước `lo` đều nhỏ hơn `key`, mọi thứ từ `hi` trở đi đều lớn hơn hoặc bằng `key`. Câu này gọi là bất biến (invariant). Chưa biết gì về mảng thì `lo = 0`, `hi = a.length`, và câu đó đúng sẵn vì hai phía đều rỗng.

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

Bất biến cho biết vì sao mỗi nhánh viết như vậy. `a[mid]` nhỏ hơn `key` thì nó thuộc phía trước, nên `lo` nhảy qua nó. Ngược lại thì nó có thể chính là đáp án, nên `hi` dừng ngay tại đó. Khi `lo` gặp `hi` thì không còn phần tử nào chưa biết.

```mermaid
flowchart TD
  S["lo = 0, hi = n"] --> C{"lo < hi?"}
  C -- "không" --> D["trả lo: vị trí đầu tiên a[i] >= key"]
  C -- "có" --> M["mid = lo + (hi - lo) / 2"]
  M --> Q{"a[mid] < key?"}
  Q -- "có" --> L["lo = mid + 1"] --> C
  Q -- "không" --> H["hi = mid"] --> C
```

Dấu `>>> 1` chia đôi mà coi tổng như số không dấu, nên lỗi của năm 2006 không xảy ra. Viết `lo + (hi - lo) / 2` cũng được.

## Lỗi biên, lặp vô hạn và giá trị trùng trong binary search

Lỗi mình gặp nhiều nhất khi duyệt code là trộn hai cách ghi đoạn. Đã lấy `hi = a.length` thì điều kiện là `lo < hi`. Lấy `hi = a.length - 1` thì phải là `lo <= hi`. Dùng lẫn hai cách thì hàm bỏ sót phần tử cuối hoặc đọc ra ngoài mảng.

Lỗi thứ hai là đoạn không ngắn lại. Còn hai phần tử, `mid` làm tròn xuống trúng `lo`, rồi code gán `lo = mid`: vòng lặp không bao giờ dừng, và trên production bạn thấy một thread chiếm hết một core CPU. Bài 1 có đúng lỗi này.

Cuối cùng là giá trị trùng nhau. `Arrays.binarySearch` trả về một vị trí khớp, không hứa là vị trí nào. Cần vị trí đầu tiên thì phải tự viết như trên, và đặt tên hàm nói rõ điều đó.

Cách kiểm tra nhanh nhất là cho hàm của bạn và một vòng `for` tìm từ đầu tới cuối chạy trên 10.000 mảng ngẫu nhiên, có cả mảng rỗng và mảng toàn số giống nhau, rồi so kết quả.

## Binary search trên khoảng giá trị thay cho mảng

Tìm kiếm nhị phân dùng được cho mọi bài toán mà câu trả lời đổi từ "chưa được" sang "được" đúng một lần. Ví dụ cần biết xe chở tối thiểu bao nhiêu cân mỗi chuyến để giao hết hàng trong 5 ngày. Tải trọng nhỏ thì không kịp, tăng dần tới một mức thì kịp, và lớn hơn nữa vẫn kịp. Lấy khoảng tải trọng có thể có, thử ở giữa, bỏ đi một nửa. Từ 1 tới 1 tỉ chỉ cần khoảng 30 lần thử.

## Đệ quy quá sâu gây StackOverflowError

Tìm kiếm nhị phân viết bằng đệ quy cũng ổn, vì chỉ sâu khoảng 30 tầng. Mỗi lời gọi chưa xong chiếm một khoảng trên stack của thread, và Java không tối ưu lời gọi đệ quy ở cuối hàm (tail call). Với stack mặc định, sâu vài chục nghìn tầng là gặp `StackOverflowError`.

Vậy khi gặp một hàm đệ quy, hãy xem độ sâu do thuật toán hay do dữ liệu quyết định. Hàm chia đôi đầu vào ở mỗi bước thì độ sâu do thuật toán, cứ giữ đệ quy. Hàm đi dọc một danh sách, hay đi theo cây comment do người dùng tạo, thì độ sâu do dữ liệu, và có thể gặp dữ liệu sâu 100.000 tầng. Khi đó hãy đổi sang vòng lặp với `ArrayDeque`, cách làm có ở [bài thực hành đệ quy](https://steelreed.com/posts/bai-tap-de-quy-va-sap-xep/). Đừng bắt `StackOverflowError` để chạy tiếp, vì lúc đó bạn không biết hàm đã dừng giữa chừng ở đâu.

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
