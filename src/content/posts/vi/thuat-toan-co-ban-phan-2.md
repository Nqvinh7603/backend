---
title: "Thuật toán cơ bản: Merge sort, Quick sort và cách Java thực sự sắp xếp"
description: "Hai thuật toán chia để trị O(n log n), cách chống worst case của quick sort, và vì sao Arrays.sort dùng dual-pivot quicksort cho primitive nhưng TimSort cho object."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [merge-sort, quicksort, timsort, dual-pivot-quicksort, comparator, external-sort]
---

> Cụm bài **Thuật toán cơ bản**: [1. Big-O và sắp xếp O(n²)](/posts/thuat-toan-co-ban) · [2. Đệ quy và tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan) · **3. Merge sort, quick sort**

Ở [phần 1](/posts/thuat-toan-co-ban) mình đã đi qua ba thuật toán sắp xếp O(n²), còn [phần 2](/posts/de-quy-va-tim-kiem-nhi-phan) là đệ quy, nền tảng của cả hai thuật toán trong bài này. Với một triệu phần tử, O(n²) là khoảng 10¹² phép tính, chạy cả tiếng đồng hồ. Phần này giới thiệu hai thuật toán **chia để trị** (divide and conquer) đưa chi phí về **O(n log n)**: **merge sort** và **quick sort**. Sau đó là phần quan trọng với người làm Java: `Arrays.sort` và `Collections.sort` thực sự dùng thuật toán gì, và những cái bẫy khi viết `Comparator`.

Ý tưởng chung của chia để trị:

1. **Chia** bài toán thành các bài con nhỏ hơn.
2. **Trị**: giải các bài con bằng đệ quy.
3. **Kết hợp** kết quả các bài con.

Merge sort làm phần việc nặng ở bước **kết hợp** (gộp), còn quick sort làm phần việc nặng ở bước **chia** (phân hoạch).

## 1. Merge sort

### 1.1. Ý tưởng

Sắp xếp từng nửa rồi **gộp** hai nửa đã sắp xếp lại với nhau.

1. Chia đôi danh sách cần sắp xếp.
2. Sắp xếp từng nửa (gọi đệ quy, base case là đoạn có 0 hoặc 1 phần tử, vốn đã sắp xếp sẵn).
3. Gộp hai nửa đã sắp xếp thành một danh sách sắp xếp.

```mermaid
flowchart TD
  A["38 27 43 3 9 82 10"] --> B["38 27 43 3"]
  A --> C["9 82 10"]
  B --> D["38 27"]
  B --> E["43 3"]
  C --> F["9 82"]
  C --> G["10"]
  D --> D2["27 38"]
  E --> E2["3 43"]
  F --> F2["9 82"]
  D2 --> H["3 27 38 43"]
  E2 --> H
  F2 --> I["9 10 82"]
  G --> I
  H --> J["3 9 10 27 38 43 82"]
  I --> J
```

### 1.2. Bước gộp (merge)

Đây là trái tim của thuật toán. Hai nửa đã có thứ tự, nên chỉ cần hai con trỏ `i` và `j` ở đầu mỗi nửa: mỗi bước lấy phần tử nhỏ hơn trong hai, đưa vào kết quả, rồi tiến con trỏ đó lên. Một nửa hết thì chép nốt phần còn lại của nửa kia. Mỗi phần tử được đụng tới đúng một lần, nên gộp hai đoạn tổng độ dài `n` mất O(n).

Ví dụ gộp `[3, 27, 38, 43]` và `[9, 10, 82]`: lấy 3, rồi 9, 10, 27, 38, 43; nửa trái hết thì chép nốt 82.

### 1.3. Code

```java
static void mergeSort(int[] a) {
    if (a.length < 2) return;
    int[] buf = new int[a.length];             // cấp phát MỘT lần, dùng lại ở mọi tầng
    mergeSort(a, buf, 0, a.length - 1);
}

private static void mergeSort(int[] a, int[] buf, int lo, int hi) {
    if (lo >= hi) return;                      // base case: 0 hoặc 1 phần tử
    int mid = (lo + hi) >>> 1;
    mergeSort(a, buf, lo, mid);
    mergeSort(a, buf, mid + 1, hi);
    if (a[mid] <= a[mid + 1]) return;          // hai nửa đã đúng thứ tự, khỏi gộp
    merge(a, buf, lo, mid, hi);
}

private static void merge(int[] a, int[] buf, int lo, int mid, int hi) {
    System.arraycopy(a, lo, buf, lo, hi - lo + 1);
    int i = lo, j = mid + 1, k = lo;
    while (i <= mid && j <= hi) {
        if (buf[i] <= buf[j]) a[k++] = buf[i++];   // <= (không phải <) để giữ stable
        else a[k++] = buf[j++];
    }
    while (i <= mid) a[k++] = buf[i++];
    while (j <= hi) a[k++] = buf[j++];             // thực ra phần này đã đúng chỗ sẵn
}
```

Ba chi tiết nhỏ nhưng là điểm cộng khi phỏng vấn:

- **Cấp phát buffer một lần.** Nhiều bản cài đặt tạo mảng tạm mới ở mỗi lần gộp, sinh ra O(n log n) rác cho GC.
- **Bỏ qua bước gộp** khi `a[mid] <= a[mid + 1]`. Nhờ vậy mảng đã sắp xếp chỉ tốn O(n).
- **Dùng `<=` khi so sánh** để phần tử bên trái được lấy trước khi bằng nhau. Đây chính là thứ làm merge sort **stable**.

### 1.4. Độ phức tạp

Gọi `T(n)` là thời gian sắp xếp `n` phần tử: `T(n) = 2·T(n/2) + c·n` (hai bài con một nửa, cộng chi phí gộp tuyến tính).

Nhìn theo cây đệ quy: có **log₂ n tầng**, và ở mỗi tầng tổng độ dài các đoạn cần gộp luôn là `n`, nên mỗi tầng tốn O(n). Tổng cộng **O(n log n)**.

```mermaid
flowchart TD
  L0["Tầng 0: 1 đoạn n phần tử, gộp tốn n"] --> L1["Tầng 1: 2 đoạn n/2, tổng tốn n"]
  L1 --> L2["Tầng 2: 4 đoạn n/4, tổng tốn n"]
  L2 --> LD["..."]
  LD --> LK["Tầng log n: n đoạn 1 phần tử"]
```

| | Merge sort |
| --- | --- |
| Tốt nhất / trung bình / xấu nhất | O(n log n) cả ba (bản có kiểm tra `a[mid] <= a[mid+1]` đạt O(n) khi đã sắp xếp) |
| Bộ nhớ phụ | O(n) cho buffer + O(log n) cho stack đệ quy |
| Stable | Có |
| In-place | Không (với mảng) |

Điểm mạnh: thời gian **đảm bảo**, không có worst case xấu; stable. Điểm yếu: cần O(n) bộ nhớ phụ.

### 1.5. Merge sort ngoài sách vở

- **Linked list:** merge sort là lựa chọn tự nhiên vì không cần truy cập ngẫu nhiên, và việc gộp chỉ là nối lại con trỏ, nên không cần buffer O(n). Bài "Sort List" trên LeetCode là ví dụ điển hình.

:::til[Database dùng external merge sort khi `ORDER BY` tràn bộ nhớ sort]{level=senior}
**External sort:** khi dữ liệu lớn hơn RAM (ví dụ sắp xếp file log 100 GB), chia file thành các khối vừa bộ nhớ, sort từng khối, ghi ra đĩa, rồi **gộp k đường** (k-way merge) bằng một `PriorityQueue` chứa phần tử đầu của mỗi khối. Database làm đúng như vậy khi `ORDER BY` trên tập kết quả không vừa `work_mem` (PostgreSQL) hoặc `sort_buffer_size` (MySQL): bạn sẽ thấy "external merge" trong `EXPLAIN ANALYZE`.
:::

- **Song song hoá:** hai nửa độc lập với nhau nên dễ chạy song song. `Arrays.parallelSort` dựa trên ý tưởng này (xem phần 4).

## 2. Quick sort

### 2.1. Ý tưởng

Đưa từng phần tử về **đúng vị trí cuối cùng** của nó.

1. Chọn một phần tử làm **pivot** (chốt), gọi là X.
2. **Phân hoạch (partition):** dồn các phần tử nhỏ hơn X sang trái, lớn hơn X sang phải. Lúc này X đã nằm đúng vị trí K mà nó sẽ có trong mảng đã sắp xếp.
3. Gọi đệ quy để sắp xếp đoạn bên trái K và đoạn bên phải K. Không cần bước gộp.

```mermaid
flowchart TD
  A["7 2 9 4 3 8 | pivot = 4"] --> P["partition: 2 3 | 4 | 9 7 8"]
  P --> L["quickSort(2 3)"]
  P --> K["4 đã đúng chỗ"]
  P --> R["quickSort(9 7 8)"]
  L --> L2["2 3"]
  R --> R2["7 8 9"]
```

### 2.2. Code: Lomuto partition + pivot ngẫu nhiên

```java
static void quickSort(int[] a) {
    quickSort(a, 0, a.length - 1);
}

private static void quickSort(int[] a, int lo, int hi) {
    while (lo < hi) {
        int p = partition(a, lo, hi);
        // đệ quy vào nửa NHỎ hơn, nửa lớn xử lý bằng vòng lặp
        // -> độ sâu stack tối đa O(log n), kể cả khi chia lệch
        if (p - lo < hi - p) {
            quickSort(a, lo, p - 1);
            lo = p + 1;
        } else {
            quickSort(a, p + 1, hi);
            hi = p - 1;
        }
    }
}

private static int partition(int[] a, int lo, int hi) {
    int r = ThreadLocalRandom.current().nextInt(lo, hi + 1);
    swap(a, r, hi);                      // đưa pivot ngẫu nhiên về cuối
    int pivot = a[hi];
    int store = lo;                      // a[lo..store-1] luôn < pivot
    for (int i = lo; i < hi; i++) {
        if (a[i] < pivot) swap(a, i, store++);
    }
    swap(a, store, hi);                  // pivot về đúng vị trí cuối cùng
    return store;
}

private static void swap(int[] a, int i, int j) {
    int t = a[i]; a[i] = a[j]; a[j] = t;
}
```

### 2.3. Độ phức tạp và worst case

- **Trung bình O(n log n):** nếu pivot chia mảng thành hai phần tương đối cân, ta có log n tầng, mỗi tầng O(n), giống merge sort.

:::pitfall[Quick sort với pivot cố định suy biến O(n²) trên mảng đã sắp xếp]{level=mid}
**Xấu nhất O(n²):** nếu lần nào quick sort cũng chọn trúng phần tử **nhỏ nhất hoặc lớn nhất** làm pivot, mỗi lần chỉ bớt được một phần tử: `n + (n-1) + ... + 1 = O(n²)`. Trường hợp kinh điển: luôn lấy phần tử đầu hoặc cuối làm pivot, và đầu vào **đã sắp xếp sẵn**. Dữ liệu thật thì hay đã sắp xếp sẵn một phần (ID tăng dần, timestamp...).
:::

Đây là điểm slide chỉ nói lướt qua, nhưng phỏng vấn senior chắc chắn sẽ hỏi: **làm sao tránh worst case?**

| Vấn đề | Cách xử lý |
| --- | --- |
| Pivot tệ trên dữ liệu đã sắp xếp | **Pivot ngẫu nhiên** (worst case vẫn có nhưng xác suất cực nhỏ) hoặc **median-of-three** (trung vị của đầu, giữa, cuối) |
| Nhiều phần tử trùng nhau | **Phân hoạch 3 đường** (Dutch national flag): `< pivot`, `= pivot`, `> pivot`. Đoạn bằng pivot không cần sắp xếp tiếp |
| Stack đệ quy sâu O(n) khi chia lệch | **Đệ quy vào nửa nhỏ hơn**, lặp với nửa lớn hơn: độ sâu luôn ≤ log₂ n |
| Kẻ tấn công cố tình tạo input xấu | **Introsort**: đếm độ sâu, vượt quá ~2·log n thì chuyển sang heap sort, đảm bảo O(n log n) |
| Đoạn nhỏ, overhead đệ quy lớn | Dưới vài chục phần tử thì chuyển sang **insertion sort** |

:::pitfall[Lomuto partition suy biến O(n²) khi mọi phần tử bằng nhau]{level=mid}
Lưu ý: Lomuto partition (kể cả với pivot ngẫu nhiên) với một mảng **toàn phần tử bằng nhau** vẫn ra O(n²), vì mọi phần tử đều dồn về một phía. Đó là lý do cần phân hoạch 3 đường:

```java
static void quickSort3Way(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int pivot = a[ThreadLocalRandom.current().nextInt(lo, hi + 1)];
    int lt = lo, i = lo, gt = hi;
    // bất biến: a[lo..lt-1] < pivot, a[lt..i-1] == pivot, a[gt+1..hi] > pivot
    while (i <= gt) {
        if (a[i] < pivot) swap(a, lt++, i++);
        else if (a[i] > pivot) swap(a, i, gt--);   // không tăng i: phần tử mới đổi vào chưa xét
        else i++;
    }
    quickSort3Way(a, lo, lt - 1);
    quickSort3Way(a, gt + 1, hi);
}
```

Với mảng một triệu phần tử giống hệt nhau, bản này chạy một lượt O(n) là xong (mình đã thử).
:::

:::tradeoff[Hoare partition vs Lomuto partition]{level=senior}
**Hoare partition** là cách phân hoạch nguyên bản của Tony Hoare: hai con trỏ chạy từ hai đầu vào giữa và đổi chỗ các cặp sai phía. Nó swap ít hơn Lomuto khoảng 3 lần và xử lý phần tử trùng tốt hơn, nhưng dễ viết sai hơn (vị trí trả về không phải là vị trí cuối của pivot). Lomuto (một con trỏ quét, dồn phần tử nhỏ hơn pivot về trái) dễ viết và dễ chứng minh đúng hơn, nhưng suy biến khi có nhiều phần tử trùng.
:::

### 2.4. Tính chất

| | Quick sort |
| --- | --- |
| Trung bình | O(n log n) |
| Xấu nhất | O(n²) (introsort: O(n log n)) |
| Bộ nhớ phụ | O(log n) stack nếu đệ quy vào nửa nhỏ; O(n) nếu cài ngây thơ |
| Stable | Không |
| In-place | Có |

:::tradeoff[Quick sort vs merge sort trên thực tế]{level=mid}
Vì sao quick sort thường **nhanh hơn merge sort trên thực tế** dù cùng O(n log n)? Nó sắp xếp tại chỗ, không chép qua lại buffer, các vòng lặp quét tuần tự rất thân thiện với cache, và hằng số nhỏ. Đổi lại nó không stable và có worst case O(n²). Merge sort tốn O(n) bộ nhớ phụ nhưng stable và đảm bảo O(n log n), nên hợp khi cần stable, cần thời gian đảm bảo, hoặc sort linked list / external sort.
:::

## 3. So sánh các thuật toán sắp xếp

| Thuật toán | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ phụ | Stable | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| Bubble | O(n) | O(n²) | O(n²) | O(1) | Có | Chỉ để học |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | Không | Ít swap nhất |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Có | Tốt cho mảng nhỏ / gần sắp xếp |
| Merge | O(n log n) | O(n log n) | O(n log n) | O(n) | Có | Đảm bảo thời gian, external sort |
| Quick | O(n log n) | O(n log n) | O(n²) | O(log n) | Không | Nhanh nhất trên thực tế |
| Heap | O(n log n) | O(n log n) | O(n log n) | O(1) | Không | Đảm bảo + in-place, nhưng không thân thiện cache |
| Counting / Radix | O(n + k) | O(n + k) | O(n + k) | O(n + k) | Có | Chỉ cho khoá nguyên trong miền nhỏ |
| TimSort | O(n) | O(n log n) | O(n log n) | O(n) | Có | Mặc định cho object trong Java, Python |

**Giới hạn dưới:** mọi thuật toán sắp xếp dựa trên **so sánh** đều cần ít nhất **Ω(n log n)** phép so sánh trong trường hợp xấu nhất. Lý do: có `n!` hoán vị có thể, mỗi phép so sánh chỉ cho 1 bit thông tin, nên cần ít nhất `log₂(n!) ≈ n log₂ n` phép so sánh. Counting sort và radix sort "phá" được giới hạn này vì chúng không so sánh mà dùng trực tiếp giá trị của khoá làm chỉ số.

## 4. Java thực sự sắp xếp như thế nào

Đây là phần mình thấy đáng giá nhất cho phỏng vấn Java.

### 4.1. `Arrays.sort` với mảng primitive: Dual-Pivot Quicksort

- Từ **Java 7**, `Arrays.sort(int[])` (và `long[]`, `double[]`...) dùng **Dual-Pivot Quicksort** của Vladimir Yaroslavskiy: chọn **hai** pivot `P1 ≤ P2`, chia mảng làm ba phần `< P1`, `P1..P2`, `> P2`. Thực nghiệm cho thấy nhanh hơn quick sort một pivot, chủ yếu vì ít lần đọc bộ nhớ hơn.

:::til[`Arrays.sort` cho primitive được viết lại ở Java 14 với worst case O(n log n)]{level=senior}
Từ **Java 14** (JDK-8226297), Dual-Pivot Quicksort trong `Arrays.sort(int[])` được viết lại với nhiều cải tiến: dùng insertion sort cho đoạn rất nhỏ, phát hiện và **gộp các run** đã có thứ tự sẵn (dữ liệu gần sắp xếp chạy rất nhanh), và **chuyển sang heap sort** khi đệ quy quá sâu, nên worst case được đảm bảo **O(n log n)**. Với `byte[]`, `char[]`, `short[]` đủ lớn thì dùng **counting sort**.
:::

- **Không stable**, nhưng với primitive điều đó không quan trọng: hai số `5` giống hệt nhau, không ai phân biệt được cái nào đứng trước.

### 4.2. `Arrays.sort(Object[])`, `Collections.sort`, `List.sort`: TimSort

- Với object, Java dùng **TimSort** (từ **Java 7**, mượn từ Python của Tim Peters). Đây là thuật toán lai giữa merge sort và insertion sort:
  1. Quét mảng tìm các **run**: đoạn đã tăng dần sẵn (đoạn giảm dần thì đảo lại).
  2. Run ngắn hơn **minrun** (trong JDK là khoảng 16 tới 32; Python dùng 32 tới 64) thì kéo dài bằng **binary insertion sort**.
  3. **Gộp** các run theo quy tắc trên một stack để luôn cân bằng, dùng kỹ thuật **galloping** (tìm kiếm theo bước nhảy mũ) khi một run liên tục "thắng".
- **Stable**, tốt nhất **O(n)** với dữ liệu đã sắp xếp, xấu nhất **O(n log n)**, bộ nhớ phụ tối đa n/2 tham chiếu.

:::tradeoff[Vì sao Java sort primitive bằng quick sort nhưng object bằng TimSort]{level=mid}
**Vì sao object phải stable?** Vì object có danh tính và nhiều trường. Sắp xếp danh sách đơn hàng theo khách hàng sau khi đã sắp xếp theo số tiền, bạn muốn trong cùng khách hàng thì thứ tự theo số tiền vẫn giữ nguyên. Đây là lý do thiết kế: primitive dùng quick sort (nhanh, in-place, không stable nhưng hai giá trị bằng nhau không phân biệt được), object dùng TimSort (stable, đổi lại tốn tới n/2 tham chiếu bộ nhớ phụ).
:::

```java
record Order(String customer, int amount) {}

List<Order> orders = new ArrayList<>(List.of(
    new Order("bob", 30), new Order("alice", 10),
    new Order("bob", 10), new Order("alice", 30)));

orders.sort(Comparator.comparingInt(Order::amount));   // lần 1: theo số tiền
orders.sort(Comparator.comparing(Order::customer));    // lần 2: theo khách hàng, stable
// [alice 10, alice 30, bob 10, bob 30]

// gọn hơn, một lần sort với khoá phụ:
orders.sort(Comparator.comparing(Order::customer).thenComparingInt(Order::amount));
```

:::til[`Collections.sort` trên `LinkedList` vẫn là O(n log n)]{level=mid}
`Collections.sort(list)` chỉ gọi `list.sort(null)`. `ArrayList.sort` sắp xếp trực tiếp trên mảng bên trong. Implementation mặc định của `List.sort` thì chép ra mảng, sort, rồi ghi ngược lại qua `ListIterator`, nên sort một `LinkedList` vẫn là O(n log n) chứ không phải thảm hoạ.
:::

- `List.of(...)` là bất biến nên `sort` ném `UnsupportedOperationException`.

### 4.3. `Arrays.parallelSort`

:::pitfall[`Arrays.parallelSort` dùng chung ForkJoin common pool với cả ứng dụng]{level=senior}
`Arrays.parallelSort` chia mảng thành các khối, sort song song trên **ForkJoin common pool**, rồi gộp. Chỉ thực sự song song khi mảng lớn hơn ngưỡng 8192 phần tử (`1 << 13`); nhỏ hơn thì dùng `Arrays.sort` bình thường. Trên server, nhớ rằng common pool được **chia sẻ** với `parallelStream` và `CompletableFuture` mặc định, nên sort song song trong request handler có thể tranh tài nguyên với phần còn lại của ứng dụng.
:::

### 4.4. Bẫy khi viết Comparator

:::pitfall[Comparator `(x, y) -> x - y` sai khi phép trừ tràn số]{level=mid}
**Bẫy 1: so sánh bằng phép trừ.**

```java
Comparator<Integer> bad = (x, y) -> x - y;          // SAI khi có số âm lớn
bad.compare(Integer.MIN_VALUE, 1);                  // ra 2147483647: báo MIN_VALUE > 1 !
Comparator<Integer> good = Integer::compare;        // hoặc Comparator.naturalOrder()
```

`Integer.MIN_VALUE - 1` tràn thành số dương lớn nhất. Dùng `Integer.compare`, `Long.compare`, hoặc `Comparator.comparingInt(...)`.
:::

:::pitfall[Comparator vi phạm contract làm TimSort ném `IllegalArgumentException`]{level=senior}
**Bẫy 2: vi phạm contract.** Comparator phải nhất quán: `sgn(compare(a,b)) == -sgn(compare(b,a))`, bắc cầu, và kết quả không đổi trong lúc sort. Vi phạm (ví dụ so sánh theo giá trị random, theo thời gian hiện tại, hay so sánh `double` có `NaN` bằng `<`/`>`) thì TimSort có thể ném `IllegalArgumentException: Comparison method violates its general contract!`. Lỗi này thường **chỉ xuất hiện trên production** với dữ liệu đủ lớn, vì TimSort chỉ phát hiện được sự mâu thuẫn ở một số nhánh của bước gộp, mà các nhánh đó chỉ chạy tới khi run đủ dài.
:::

:::pitfall[Comparator thứ tự tự nhiên ném `NullPointerException` khi gặp `null`]{level=junior}
**Bẫy 3: `null`.** Comparator tự nhiên ném `NullPointerException` khi gặp `null`. Dùng `Comparator.nullsFirst(...)` hoặc `nullsLast(...)`.
:::

:::pitfall[`BigDecimal.compareTo` không nhất quán với `equals`]{level=mid}
**Bẫy 4: `compareTo` không nhất quán với `equals`.** `new BigDecimal("1.0")` và `new BigDecimal("1.00")` có `compareTo == 0` nhưng `equals == false`. Cho vào `TreeSet` thì chỉ giữ một; cho vào `HashSet` thì giữ cả hai.
:::

### 4.5. Sort ở database hay ở ứng dụng?

:::tradeoff[Sort ở database hay ở ứng dụng]{level=mid}
Quy tắc thực tế cho backend: **sort ở nơi dữ liệu nằm**. `ORDER BY created_at DESC LIMIT 20` với index trên `created_at` thì database chỉ đọc 20 dòng theo thứ tự của index, không sort gì cả. Kéo 1 triệu dòng lên ứng dụng để `list.sort(...)` vừa tốn mạng, vừa tốn heap, vừa tạo áp lực GC. Chỉ sort ở ứng dụng khi dữ liệu đã nằm sẵn trong bộ nhớ hoặc thứ tự phụ thuộc logic không biểu diễn được trong SQL. Cần "top K" trong luồng dữ liệu lớn thì dùng `PriorityQueue` kích thước K, O(n log K), thay vì sort toàn bộ.
:::

## Xem minh hoạ trực quan

Visualiser của HackerEarth cho phép nhập mảng và xem từng bước chia, gộp, phân hoạch:

- Merge sort: <https://www.hackerearth.com/practice/algorithms/sorting/merge-sort/visualize/>
- Quick sort: <https://www.hackerearth.com/practice/algorithms/sorting/quick-sort/visualize/>

## Bài tập

### Bài 1: Live coding "Sort an Array"

Đề (diễn đạt lại, LeetCode 912): cho một mảng số nguyên, trả về mảng đã sắp xếp tăng dần, **không** dùng hàm sort có sẵn, với thời gian O(n log n) và dùng ít bộ nhớ phụ nhất có thể. Kích thước tới 5·10⁴, giá trị trong khoảng `[-5·10⁴, 5·10⁴]`.

**Lời giải 1: merge sort** (code ở mục 1.3).

```java
public int[] sortArray(int[] nums) {
    mergeSort(nums);
    return nums;
}
```

O(n log n) đảm bảo, O(n) bộ nhớ phụ. Đây là lựa chọn an toàn nhất khi đề có test cố tình đánh vào worst case.

**Lời giải 2: quick sort 3 đường + pivot ngẫu nhiên** (code ở mục 2.3).

```java
public int[] sortArray(int[] nums) {
    quickSort3Way(nums, 0, nums.length - 1);
    return nums;
}
```

O(n log n) kỳ vọng, O(log n) stack kỳ vọng. Bài này trên LeetCode có test mảng đã sắp xếp và mảng nhiều phần tử trùng, nên quick sort lấy pivot cố định hoặc dùng Lomuto thuần sẽ bị **Time Limit Exceeded**. Đây đúng là bài học của mục 2.3.

**Lời giải 3: counting sort.** Miền giá trị chỉ có 10⁵ + 1 giá trị, nên đếm tần suất rồi ghi lại là O(n + k):

```java
public int[] sortArray(int[] nums) {
    final int OFFSET = 50_000;
    int[] count = new int[2 * OFFSET + 1];
    for (int x : nums) count[x + OFFSET]++;
    int k = 0;
    for (int v = 0; v < count.length; v++)
        while (count[v]-- > 0) nums[k++] = v - OFFSET;
    return nums;
}
```

:::tradeoff[Counting sort vs merge sort vs quick sort cho bài "Sort an Array"]{level=mid}
Với LeetCode 912 (tới 5·10⁴ phần tử, giá trị trong `[-5·10⁴, 5·10⁴]`): merge sort đảm bảo O(n log n) nhưng tốn O(n) bộ nhớ phụ; quick sort 3 đường + pivot ngẫu nhiên chỉ cần O(log n) stack kỳ vọng nhưng là O(n log n) kỳ vọng chứ không đảm bảo; counting sort là O(n + k). Counting sort nhanh nhất trong ba cách cho đề này, nhưng chỉ dùng được vì miền giá trị nhỏ và biết trước. Nói được trade-off này trong phỏng vấn là điểm cộng.
:::

Mình đã chạy cả merge sort và hai bản quick sort với 2.000 mảng ngẫu nhiên (đối chiếu với `Arrays.sort`), mảng một triệu phần tử đã sắp xếp và mảng một triệu phần tử giống hệt nhau.

### Bài 2 (tự đặt): Sắp xếp theo nhiều khoá

Đề: cho danh sách nhân viên `(department, salary, name)`, sắp xếp theo phòng ban tăng dần, cùng phòng thì lương giảm dần, cùng lương thì theo tên.

```java
record Employee(String department, long salary, String name) {}

employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary, Comparator.reverseOrder())
        .thenComparing(Employee::name, Comparator.nullsLast(Comparator.naturalOrder())));
```

:::pitfall[`.reversed()` ở cuối chuỗi comparator đảo toàn bộ chuỗi, không chỉ khoá cuối]{level=mid}
Khi sort theo nhiều khoá (ví dụ phòng ban tăng dần, lương giảm dần), dùng `thenComparing(keyExtractor, Comparator.reverseOrder())` để đảo **chỉ** khoá lương. Gọi `.reversed()` ở cuối chuỗi sẽ đảo **toàn bộ** comparator phía trước, một lỗi rất hay gặp.
:::

## Câu hỏi phỏng vấn

### Junior

:::interview[Merge sort hoạt động thế nào? Độ phức tạp?]{level=junior}
Chia đôi mảng, sắp xếp đệ quy từng nửa, rồi gộp hai nửa đã sắp xếp bằng hai con trỏ. Có log n tầng, mỗi tầng gộp tốn O(n), nên O(n log n) trong mọi trường hợp. Cần O(n) bộ nhớ phụ và là stable.
:::

:::interview[Quick sort hoạt động thế nào? Khi nào rơi vào O(n²)?]{level=junior}
Chọn pivot, phân hoạch để phần tử nhỏ hơn sang trái, lớn hơn sang phải, pivot nằm đúng chỗ, rồi đệ quy hai bên. Rơi vào O(n²) khi pivot liên tục là min hoặc max, ví dụ lấy phần tử đầu làm pivot trên mảng đã sắp xếp.
:::

:::interview[Merge sort và quick sort khác nhau ở đâu?]{level=junior}
Merge sort chia dễ, gộp khó; quick sort chia khó (partition), không cần gộp. Merge sort stable, đảm bảo O(n log n), tốn O(n) bộ nhớ. Quick sort in-place, thường nhanh hơn trên thực tế, không stable, worst case O(n²).
:::

### Mid

:::interview[Làm sao tránh worst case của quick sort?]{level=mid}
Chọn pivot ngẫu nhiên hoặc median-of-three; dùng phân hoạch 3 đường khi có nhiều phần tử trùng; đệ quy vào nửa nhỏ để giới hạn stack O(log n); và theo kiểu introsort, chuyển sang heap sort khi đệ quy quá sâu để đảm bảo O(n log n).
:::

:::interview[Arrays.sort(int[]) và Arrays.sort(Object[]) dùng thuật toán gì? Vì sao khác nhau?]{level=mid}
Primitive dùng Dual-Pivot Quicksort (từ Java 7, viết lại ở Java 14 với fallback heap sort). Object dùng TimSort. Primitive không cần stable vì các giá trị bằng nhau không phân biệt được, nên chọn thuật toán nhanh và in-place. Object cần stable vì có nhiều trường và người dùng hay sort nhiều lần theo các khoá khác nhau.
:::

:::interview[Vì sao `(a, b) -> a - b` là comparator nguy hiểm?]{level=mid}
Phép trừ có thể tràn số: `Integer.MIN_VALUE - 1` thành số dương, nên comparator trả sai dấu, kết quả sort sai hoặc TimSort ném "Comparison method violates its general contract!". Dùng `Integer.compare` hoặc `Comparator.comparingInt`.
:::

:::interview[Giới hạn dưới của sắp xếp dựa trên so sánh là gì? Counting sort vượt qua bằng cách nào?]{level=mid}
Ω(n log n), vì phải phân biệt n! hoán vị, mỗi phép so sánh cho 1 bit, cần log₂(n!) ≈ n log n phép. Counting/radix sort không so sánh mà dùng giá trị khoá làm chỉ số, nên đạt O(n + k), nhưng chỉ áp dụng được cho khoá nguyên trong miền nhỏ (hoặc chia được thành chữ số).
:::

### Senior

:::interview[TimSort hoạt động thế nào và vì sao nó hợp với dữ liệu thật?]{level=senior}
Tìm các run tăng dần (hoặc giảm dần rồi đảo lại), kéo dài run ngắn tới minrun bằng binary insertion sort, rồi gộp các run theo các bất biến trên một stack để việc gộp luôn cân bằng; khi một phía thắng liên tục thì chuyển sang galloping để nhảy nhanh. Dữ liệu thật thường đã có thứ tự cục bộ (append theo thời gian, list gần sắp xếp), nên TimSort đạt gần O(n) ở đó, trong khi vẫn đảm bảo O(n log n) và stable.
:::

:::interview[Cần sắp xếp file 100 GB trên máy 8 GB RAM. Làm thế nào?]{level=senior}
External merge sort: đọc từng khối vừa RAM (ví dụ 1 GB), sort trong bộ nhớ, ghi ra file tạm (khoảng 100 run). Sau đó k-way merge: mở tất cả run, dùng min-heap (`PriorityQueue`) giữ phần tử đầu của mỗi run, mỗi lần lấy min ra ghi vào output và nạp phần tử kế tiếp của run đó. Đọc/ghi tuần tự với buffer lớn để tận dụng đĩa. Nếu số run quá nhiều thì gộp nhiều lượt. Đây cũng là cách database xử lý ORDER BY khi tràn bộ nhớ sort.
:::

:::interview[Lỗi "Comparison method violates its general contract!" là gì và debug thế nào?]{level=senior}
TimSort phát hiện comparator không nhất quán (không đối xứng, không bắc cầu, hoặc kết quả thay đổi trong lúc sort). Nguyên nhân hay gặp: so sánh bằng phép trừ bị tràn, xử lý `null` hoặc `NaN` sai, so sánh theo dữ liệu bị thay đổi đồng thời bởi luồng khác, hoặc comparator dựa trên thời gian/random. Lỗi chỉ lộ ra với dữ liệu đủ lớn nên thường thấy ở production. Cách sửa: viết comparator bằng `Comparator.comparing...`, kiểm tra contract bằng property-based test, và sort trên snapshot bất biến. Flag `java.util.Arrays.useLegacyMergeSort` chỉ che giấu lỗi, không sửa.
:::

:::interview[Có nên dùng Arrays.parallelSort trong một web service không?]{level=senior}
Cân nhắc kỹ. Nó chạy trên ForkJoin common pool, dùng chung với parallel stream và các tác vụ async mặc định, nên dưới tải cao có thể làm tăng latency của các request khác thay vì giảm. Chỉ có lợi với mảng rất lớn (vượt xa ngưỡng 8192) và khi máy còn core rảnh. Trong service nhiều request đồng thời, các core vốn đã bận, nên sort tuần tự thường tốt hơn; còn job batch thì parallelSort hợp lý. Luôn đo bằng benchmark.
:::

:::interview[Cần lấy top 100 sản phẩm bán chạy nhất từ luồng 10 triệu bản ghi. Có cần sort toàn bộ không?]{level=senior}
Không. Dùng min-heap kích thước 100: duyệt từng bản ghi, nếu lớn hơn đỉnh heap thì thay đỉnh. O(n log k) thời gian, O(k) bộ nhớ, và xử lý được dạng streaming. Nếu dữ liệu nằm trong DB thì `ORDER BY sales DESC LIMIT 100` với index phù hợp. Quickselect cho O(n) trung bình nếu toàn bộ dữ liệu đã nằm trong mảng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| divide and conquer | /dɪˈvaɪd ənd ˈkɑːŋkər/ | chia để trị | "Both merge sort and quicksort are divide-and-conquer algorithms." |
| merge | /mɜːrdʒ/ | gộp | "Merging two sorted halves takes linear time." |
| pivot | /ˈpɪvət/ | phần tử chốt | "A random pivot makes the worst case very unlikely." |
| partition | /pɑːrˈtɪʃən/ | phân hoạch | "After partitioning, the pivot is in its final position." |
| degenerate case | /dɪˈdʒɛnərət keɪs/ | trường hợp suy biến | "Sorted input is the degenerate case for a naive quicksort." |
| three-way partitioning | /θriː weɪ pɑːrˈtɪʃənɪŋ/ | phân hoạch ba đường | "Three-way partitioning handles lots of duplicate keys." |
| recursion depth | /rɪˈkɜːrʒən dɛpθ/ | độ sâu đệ quy | "Recursing into the smaller side bounds the recursion depth to log n." |
| run | /rʌn/ | đoạn đã có thứ tự | "TimSort detects natural runs in the input." |
| galloping | /ˈɡæləpɪŋ/ | nhảy theo bước mũ | "Galloping speeds up merges when one run keeps winning." |
| lower bound | /ˈloʊər baʊnd/ | cận dưới | "Comparison sorts have an n log n lower bound." |
| external sort | /ɪkˈstɜːrnəl sɔːrt/ | sắp xếp ngoài | "For data larger than RAM we'd use an external merge sort." |
| k-way merge | /keɪ weɪ mɜːrdʒ/ | gộp k đường | "A k-way merge uses a min-heap over the heads of each run." |
| comparator contract | /kəmˈpærətər ˈkɑːntrækt/ | ràng buộc của comparator | "Breaking the comparator contract can make TimSort throw." |
| tie-breaker | /ˈtaɪˌbreɪkər/ | khoá phụ phân định | "We add the ID as a tie-breaker to make the order deterministic." |
| hybrid algorithm | /ˈhaɪbrɪd ˈælɡərɪðəm/ | thuật toán lai | "Introsort is a hybrid of quicksort, heapsort and insertion sort." |
| top-k | /tɑːp keɪ/ | k phần tử lớn nhất | "For top-k we don't need a full sort, just a bounded heap." |

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
