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

Một triệu phần tử với thuật toán O(n²) ở [phần 1](/posts/thuat-toan-co-ban) cần khoảng 10¹² phép tính, chạy cả tiếng. **Chia để trị** (chia nhỏ, giải bằng [đệ quy](/posts/de-quy-va-tim-kiem-nhi-phan), rồi kết hợp) đưa về **O(n log n)**; rồi tới `Arrays.sort` và bẫy `Comparator`.

:::summary
- Merge sort: O(n log n) mọi trường hợp, stable, tốn O(n) bộ nhớ phụ.
- Quick sort: in-place, thường nhanh nhất, không stable.
- Bẫy số 1: pivot cố định trên mảng đã sắp xếp, hoặc Lomuto trên mảng toàn phần tử trùng: O(n²).
- Chống worst case: pivot ngẫu nhiên, phân hoạch 3 đường, đệ quy vào nửa nhỏ, introsort.
- Sort dựa trên so sánh cần ít nhất Ω(n log n); counting/radix sort vượt qua vì không so sánh.
- Java: primitive dùng Dual-Pivot Quicksort, object dùng TimSort (stable, O(n) khi đã sắp xếp).
- Comparator: đừng dùng `a - b` (tràn số); vi phạm contract làm TimSort ném `IllegalArgumentException`.
:::

::::sheet
### Chia để trị
**Chia để trị**: chia bài toán nhỏ ra, giải bằng đệ quy, rồi kết hợp. Nó đưa sắp xếp từ O(n²) (cả tiếng với một triệu phần tử) về **O(n log n)**.

- Merge sort: chia dễ, gộp khó
- Quick sort: chia khó (partition), không cần gộp
- Cả hai: trung bình O(n log n)

### Merge sort
Chia đôi, sort từng nửa, rồi **gộp** bằng hai con trỏ. Cây đệ quy có log n tầng, mỗi tầng gộp tốn O(n), nên luôn **O(n log n)**.

```mermaid
flowchart TD
  A["38 27 43 3"] --> B["38 27"]
  A --> C["43 3"]
  B --> D["27 38"]
  C --> E["3 43"]
  D --> F["gộp: 3 27 38 43"]
  E --> F
```

### Quick sort và pivot
Chọn **pivot**, dồn nhỏ hơn sang trái, lớn hơn sang phải; pivot nằm đúng chỗ, rồi đệ quy hai bên. In-place, nhưng pivot tệ ra **O(n²)**.

| Vấn đề | Cách chống |
| --- | --- |
| Pivot cố định, mảng đã sắp | Pivot ngẫu nhiên, median-of-three |
| Nhiều phần tử trùng | Phân hoạch 3 đường |
| Stack đệ quy sâu | Đệ quy vào nửa nhỏ |
| Input cố tình xấu | Introsort: chuyển sang heap sort |

### Chọn thuật toán nào
Sort dựa trên so sánh cần ít nhất **Ω(n log n)**; counting sort vượt qua vì dùng giá trị làm chỉ số mảng.

| Thuật toán | Xấu nhất | Stable |
| --- | --- | --- |
| Merge | O(n log n), tốn O(n) | Có |
| Quick | O(n²) | Không |
| Counting | O(n + k), khoá nhỏ | Có |
| TimSort | O(n log n), tốt nhất O(n) | Có |

### Java sắp xếp thế nào
Primitive dùng **Dual-Pivot Quicksort** (không cần stable: hai số 5 giống hệt nhau). Object dùng **TimSort**: stable, gộp các run có sẵn.

```java
// Arrays.sort(int[]): Dual-Pivot Quicksort
// List.sort, Collections.sort: TimSort
orders.sort(Comparator
    .comparing(Order::customer)
    .thenComparingInt(Order::amount));
```

### Bẫy Comparator và nơi sort
**Comparator** phải đối xứng, bắc cầu, không đổi kết quả. Ở backend, **sort ở nơi dữ liệu nằm**: `ORDER BY` có index.

- `(x, y) -> x - y` tràn số; dùng `Integer.compare`
- Vi phạm contract: TimSort ném `IllegalArgumentException`
- `null` gây `NullPointerException`; dùng `nullsFirst`/`nullsLast`
- Top K: `PriorityQueue` cỡ K, O(n log K)

### Ghi nhớ
- Merge sort stable nhờ so sánh `<=`, lấy bên trái trước.
- Quick sort nhanh nhất thực tế: in-place, thân thiện cache.
- Cấp phát buffer merge một lần, dùng lại mọi tầng.
- File lớn hơn RAM: external merge sort, gộp k đường.
### Điểm phỏng vấn
- Tránh worst case quick sort? → Pivot ngẫu nhiên, 3 đường, introsort.
- Vì sao primitive và object sort khác nhau? → Object cần stable, primitive thì không.
- Vì sao `a - b` nguy hiểm? → Phép trừ tràn số, trả sai dấu.
### Lỗi thường gặp
- Lomuto trên mảng toàn phần tử trùng vẫn O(n²), dù pivot ngẫu nhiên.
- `.reversed()` cuối chuỗi đảo toàn bộ comparator, không chỉ khoá cuối.
- Gọi `sort` trên `List.of(...)`: ném `UnsupportedOperationException`.
::::

## 1. Merge sort

**Ý chính:** sắp từng nửa rồi gộp bằng hai con trỏ; luôn O(n log n), stable.

### 1.1. Ý tưởng

Chia đôi, sort từng nửa bằng đệ quy (base case: đoạn 0 hoặc 1 phần tử), rồi gộp.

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

Hai con trỏ `i`, `j` ở đầu mỗi nửa, mỗi bước lấy phần tử nhỏ hơn: O(n). Gộp `[3, 27, 38, 43]` và `[9, 10, 82]`: 3, 9, 10, 27, 38, 43, rồi 82.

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

Điểm cộng khi phỏng vấn: cấp phát buffer **một lần** (tránh O(n log n) rác cho GC), bỏ gộp khi `a[mid] <= a[mid + 1]` (mảng đã sắp chỉ O(n)), và so sánh bằng `<=` để bằng nhau lấy bên trái trước, thứ làm merge sort **stable**.

### 1.4. Độ phức tạp

`T(n) = 2·T(n/2) + c·n`: cây đệ quy **log₂ n tầng**, mỗi tầng gộp tổng `n` phần tử, nên **O(n log n)**.

```mermaid
flowchart TD
  L0["Tầng 0: 1 đoạn n phần tử, gộp tốn n"] --> L1["Tầng 1: 2 đoạn n/2, tổng tốn n"]
  L1 --> L2["Tầng 2: 4 đoạn n/4, tổng tốn n"]
  L2 --> LD["..."]
  LD --> LK["Tầng log n: n đoạn 1 phần tử"]
```

### 1.5. Merge sort ngoài sách vở

Linked list không cần buffer O(n); hai nửa độc lập nên dễ song song (mục 4.3).

:::til[Database dùng external merge sort khi `ORDER BY` tràn bộ nhớ sort]{level=senior}
Dữ liệu lớn hơn RAM: sort từng khối vừa bộ nhớ, ghi đĩa, rồi **gộp k đường** bằng `PriorityQueue`. Kết quả `ORDER BY` không vừa `work_mem` (PostgreSQL) hoặc `sort_buffer_size` (MySQL) thì `EXPLAIN ANALYZE` hiện "external merge".
:::

::::deep[Thêm về merge sort]
| | Merge sort |
| --- | --- |
| Tốt nhất / trung bình / xấu nhất | O(n log n) cả ba (bản có kiểm tra `a[mid] <= a[mid+1]` đạt O(n) khi đã sắp xếp) |
| Bộ nhớ phụ | O(n) buffer + O(log n) stack đệ quy |
| Stable | Có |
| In-place | Không (với mảng) |

- Bước gộp: tiến con trỏ vừa lấy; một nửa hết thì chép nốt nửa kia. Stable nghĩa là giữ nguyên thứ tự của các phần tử bằng nhau. Mỗi phần tử được đụng một lần khi gộp, nên gộp `n` phần tử tốn O(n).
- `T(n)` là hai bài con một nửa cộng chi phí gộp tuyến tính.
- Linked list: không cần truy cập ngẫu nhiên, gộp chỉ là nối lại con trỏ; ví dụ điển hình là bài "Sort List" trên LeetCode. `Arrays.parallelSort` dựa trên ý song song hoá.
- External sort ví dụ cho file log 100 GB; `PriorityQueue` chứa phần tử đầu của mỗi khối (k-way merge).
::::

## 2. Quick sort

**Ý chính:** nhanh và in-place, nhưng pivot tệ làm nó O(n²); cái cần học là cách chống worst case.

### 2.1. Ý tưởng

Chọn **pivot** X, **phân hoạch** (nhỏ hơn X sang trái, lớn hơn sang phải, X nằm đúng vị trí K), rồi đệ quy hai bên K. Không cần bước gộp.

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

Lomuto: một con trỏ quét từ trái, gặp phần tử nhỏ hơn pivot thì dồn về đầu đoạn.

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

Pivot chia tương đối cân thì log n tầng, mỗi tầng O(n): trung bình **O(n log n)**. Câu senior hay hỏi: **làm sao tránh worst case?**

:::pitfall[Quick sort với pivot cố định suy biến O(n²) trên mảng đã sắp xếp]{level=mid}
Lấy đầu/cuối làm pivot trên mảng **đã sắp xếp** (ID tăng dần, timestamp): `n + (n-1) + ... + 1 = O(n²)`.
:::

| Vấn đề | Cách xử lý |
| --- | --- |
| Pivot tệ trên dữ liệu đã sắp xếp | **Pivot ngẫu nhiên** hoặc **median-of-three** |
| Nhiều phần tử trùng nhau | **Phân hoạch 3 đường**: `< pivot`, `= pivot`, `> pivot` |
| Stack đệ quy sâu O(n) | **Đệ quy vào nửa nhỏ**: độ sâu ≤ log₂ n |
| Input xấu cố tình | **Introsort**: vượt độ sâu ~2·log n thì sang heap sort |
| Đoạn nhỏ | Dưới vài chục phần tử thì **insertion sort** |

:::pitfall[Lomuto partition suy biến O(n²) khi mọi phần tử bằng nhau]{level=mid}
Kể cả pivot ngẫu nhiên. Phân hoạch 3 đường sửa được:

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

Một triệu phần tử giống hệt nhau: một lượt O(n) là xong (mình đã thử).
:::

### 2.4. Tính chất

:::tradeoff[Quick sort vs merge sort trên thực tế]{level=mid}
Quick sort (bộ nhớ phụ O(log n)) thường **nhanh hơn**: tại chỗ, thân thiện cache, hằng số nhỏ. Merge sort khi cần stable, thời gian đảm bảo, linked list hoặc external sort.
:::

::::deep[Hoare partition so với Lomuto]
:::tradeoff[Hoare partition vs Lomuto partition]{level=senior}
**Hoare partition** là cách nguyên bản của Tony Hoare: hai con trỏ chạy từ hai đầu vào giữa, đổi chỗ các cặp sai phía. Nó swap ít hơn Lomuto khoảng 3 lần và xử lý phần tử trùng tốt hơn. Đổi lại dễ viết sai hơn: vị trí trả về không phải vị trí cuối của pivot.

Lomuto dễ viết và dễ chứng minh đúng hơn, nhưng suy biến khi có nhiều phần tử trùng.
:::

- Bảng tính chất:

| | Quick sort |
| --- | --- |
| Trung bình | O(n log n) |
| Xấu nhất | O(n²) (introsort: O(n log n)) |
| Bộ nhớ phụ | O(log n) stack nếu đệ quy vào nửa nhỏ; O(n) nếu cài đặt đơn giản |
| Stable | Không |
| In-place | Có |

- Pivot ngẫu nhiên: worst case còn nhưng xác suất cực nhỏ. Median-of-three là trung vị của đầu, giữa, cuối. Phân hoạch 3 đường còn gọi Dutch national flag; đoạn bằng pivot khỏi sort tiếp. Đệ quy vào nửa nhỏ, lặp với nửa lớn. Introsort đảm bảo O(n log n); insertion sort tránh overhead đệ quy lớn.
- Pivot X sau phân hoạch nằm đúng vị trí K của nó trong mảng đã sắp xếp. Ý "trung bình O(n log n)" hay bị nói lướt.
- Lomuto trên mảng toàn phần tử bằng nhau: mọi phần tử dồn về một phía.
- Kinh điển: pivot luôn là phần tử nhỏ nhất hoặc lớn nhất. Pivot nhỏ nhất/lớn nhất thì mỗi lần chỉ bớt một phần tử. Dữ liệu thật hay đã sắp xếp một phần.
- Quick sort quét tuần tự nên thân thiện cache; nó không stable và có worst case O(n²). Quick sort nhanh hơn còn vì không chép qua lại buffer. Merge sort tốn O(n) bộ nhớ phụ nhưng đảm bảo O(n log n).
::::

## 3. So sánh các thuật toán sắp xếp

**Ý chính:** sort dựa trên so sánh không nhanh hơn Ω(n log n) ở worst case; chọn là cân stable, bộ nhớ phụ, độ ổn định.

| Thuật toán | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ phụ | Stable |
| --- | --- | --- | --- | --- | --- |
| Bubble | O(n) | O(n²) | O(n²) | O(1) | Có |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | Không |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Có |
| Merge | O(n log n) | O(n log n) | O(n log n) | O(n) | Có |
| Quick | O(n log n) | O(n log n) | O(n²) | O(log n) | Không |
| Heap | O(n log n) | O(n log n) | O(n log n) | O(1) | Không |
| Counting / Radix | O(n + k) | O(n + k) | O(n + k) | O(n + k) | Có |
| TimSort | O(n) | O(n log n) | O(n log n) | O(n) | Có |

**Vì sao Ω(n log n):** `n!` hoán vị, mỗi so sánh cho 1 bit, nên cần ít nhất `log₂(n!) ≈ n log₂ n` phép so sánh; counting/radix sort không so sánh.

::::deep[Ghi chú từng thuật toán]
- Counting sort và radix sort "phá" được giới hạn vì dùng thẳng giá trị khoá làm chỉ số mảng.
- Bubble: chỉ để học.
- Selection: ít swap nhất.
- Insertion: tốt cho mảng nhỏ / gần sắp xếp.
- Merge: đảm bảo thời gian, external sort.
- Quick: nhanh nhất trên thực tế.
- Heap: đảm bảo + in-place, nhưng không thân thiện cache.
- Counting / Radix: chỉ cho khoá nguyên trong miền nhỏ.
- TimSort: mặc định cho object trong Java, Python.
::::

## 4. Java thực sự sắp xếp như thế nào

**Ý chính:** mảng primitive dùng Dual-Pivot Quicksort; object (`Arrays.sort(Object[])`, `Collections.sort`, `List.sort`) dùng TimSort, vì object cần stable.

### 4.1. `Arrays.sort` với mảng primitive: Dual-Pivot Quicksort

Từ **Java 7**, `Arrays.sort(int[])` (và `long[]`, `double[]`...) chọn **hai** pivot `P1 ≤ P2`, chia ba phần `< P1`, `P1..P2`, `> P2`; từ **Java 14** worst case O(n log n). **Không stable**, nhưng hai số `5` bằng nhau không phân biệt được.

::::deep[Java 14 viết lại Dual-Pivot Quicksort]
:::til[`Arrays.sort` cho primitive được viết lại ở Java 14 với worst case O(n log n)]{level=senior}
Từ **Java 14** (JDK-8226297), Dual-Pivot Quicksort trong `Arrays.sort(int[])` được viết lại:

- insertion sort cho đoạn rất nhỏ;
- phát hiện và **gộp các run** đã có thứ tự sẵn, nên dữ liệu gần sắp xếp chạy rất nhanh;
- **chuyển sang heap sort** khi đệ quy quá sâu, nên worst case là **O(n log n)**.

Với `byte[]`, `char[]`, `short[]` đủ lớn thì dùng **counting sort**.
:::

- Dual-Pivot Quicksort là của Vladimir Yaroslavskiy; nhanh hơn quick sort một pivot chủ yếu vì ít lần đọc bộ nhớ hơn.
::::

### 4.2. `Arrays.sort(Object[])`, `Collections.sort`, `List.sort`: TimSort

**TimSort** (từ **Java 7**, mượn từ Python của Tim Peters) tìm các **run** đã tăng dần sẵn, kéo dài run ngắn bằng **binary insertion sort**, rồi **gộp** trên stack (có **galloping**): **stable**, tốt nhất **O(n)**, xấu nhất **O(n log n)**, bộ nhớ phụ tối đa n/2 tham chiếu.

:::tradeoff[Vì sao Java sort primitive bằng quick sort nhưng object bằng TimSort]{level=mid}
Object phải **stable**: sắp đơn theo khách hàng sau khi đã sắp theo số tiền thì thứ tự số tiền trong từng khách vẫn giữ. Primitive bằng nhau không phân biệt được nên quick sort là đủ.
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
`List.sort` mặc định chép ra mảng, sort, rồi ghi ngược qua `ListIterator`, nên sort `LinkedList` vẫn O(n log n).
:::

::::deep[Thêm về TimSort]
- Bước 1: đoạn giảm dần thì đảo lại. Bước 2: run ngắn hơn **minrun** (JDK khoảng 16 tới 32; Python 32 tới 64). Bước 3: gộp để luôn cân bằng; run liên tục "thắng" thì galloping (bước nhảy 1, 2, 4, 8...).
- `List.of(...)` bất biến nên `sort` ném `UnsupportedOperationException`; vì vậy ví dụ bọc trong `new ArrayList<>(...)`.
- Galloping là tìm theo bước nhảy mũ. Object có danh tính và nhiều trường. TimSort đổi stable lấy tới n/2 tham chiếu bộ nhớ phụ.
- Quick sort cho primitive vì nhanh, in-place. `Collections.sort(list)` chỉ gọi `list.sort(null)`; `ArrayList.sort` sắp thẳng trên mảng bên trong. Sort `LinkedList` không phải thảm hoạ.
::::

### 4.3. `Arrays.parallelSort`

Chỉ lợi với mảng lớn khi còn core rảnh; trong web service nó tranh tài nguyên với cả app.

::::deep[Ngưỡng song song và ForkJoin common pool]
:::pitfall[`Arrays.parallelSort` dùng chung ForkJoin common pool với cả ứng dụng]{level=senior}
`Arrays.parallelSort` chia mảng thành các khối, sort song song trên **ForkJoin common pool**, rồi gộp. Chỉ thực sự song song khi mảng lớn hơn ngưỡng 8192 phần tử (`1 << 13`); nhỏ hơn thì gọi `Arrays.sort` bình thường.

Common pool được **chia sẻ** với `parallelStream` và `CompletableFuture` mặc định. Sort song song trong request handler vì vậy có thể tranh tài nguyên với phần còn lại của ứng dụng.
:::
::::

### 4.4. Bẫy khi viết Comparator

:::pitfall[Comparator `(x, y) -> x - y` sai khi phép trừ tràn số]{level=mid}
```java
Comparator<Integer> bad = (x, y) -> x - y;          // SAI khi có số âm lớn
bad.compare(Integer.MIN_VALUE, 1);                  // ra 2147483647: báo MIN_VALUE > 1 !
Comparator<Integer> good = Integer::compare;        // hoặc Comparator.naturalOrder()
```

`Integer.MIN_VALUE - 1` tràn thành số dương lớn nhất. Dùng `Integer.compare`, `Long.compare`, hoặc `Comparator.comparingInt(...)`.
:::

:::pitfall[Comparator vi phạm contract làm TimSort ném `IllegalArgumentException`]{level=senior}
Comparator phải đối xứng, bắc cầu, ổn định; vi phạm thì gặp `IllegalArgumentException: Comparison method violates its general contract!`, thường **chỉ trên production**.
:::

:::pitfall[Comparator thứ tự tự nhiên ném `NullPointerException` khi gặp `null`]{level=junior}
Dùng `Comparator.nullsFirst(...)` hoặc `nullsLast(...)`.
:::

:::pitfall[`BigDecimal.compareTo` không nhất quán với `equals`]{level=mid}
`new BigDecimal("1.0")` và `new BigDecimal("1.00")`: `compareTo == 0` nhưng `equals == false`; `TreeSet` giữ một, `HashSet` giữ cả hai.
:::

::::deep[Chi tiết các bẫy Comparator]
- Comparator không được đổi kết quả trong lúc sort; TimSort "có thể" ném lỗi. Bẫy 1 là so sánh bằng phép trừ. Bẫy 3 là `null`. Bẫy 4 là `compareTo` không nhất quán với `equals`.
- Đối xứng nghĩa là `sgn(compare(a,b)) == -sgn(compare(b,a))`. Ví dụ vi phạm: so sánh theo giá trị random, theo thời gian hiện tại, hay so sánh `double` có `NaN` bằng `<`/`>`.
- Lỗi contract lộ ra với dữ liệu đủ lớn: TimSort chỉ phát hiện mâu thuẫn ở vài nhánh của bước gộp, và các nhánh đó chỉ chạy khi run đủ dài.
::::

### 4.5. Sort ở database hay ở ứng dụng?

:::tradeoff[Sort ở database hay ở ứng dụng]{level=mid}
**Sort ở nơi dữ liệu nằm**: `ORDER BY created_at DESC LIMIT 20` có index trên `created_at` chỉ đọc 20 dòng; kéo 1 triệu dòng lên để `list.sort(...)` tốn mạng, heap, GC. Top K: `PriorityQueue` kích thước K, O(n log K).
:::

::::deep[Khi nào sort ở ứng dụng]
- "Top K" là trong luồng dữ liệu lớn; DB đọc 20 dòng theo thứ tự index. Chỉ sort ở ứng dụng khi dữ liệu đã sẵn trong bộ nhớ, hoặc thứ tự phụ thuộc logic không viết được bằng SQL. Có index thì DB không sort gì cả.
- `PriorityQueue` thay vì sort toàn bộ. Top-K, gộp K danh sách đã sắp xếp và median của luồng bằng hai heap được luyện kỹ ở [bài luyện phỏng vấn cây và heap](/posts/cay-va-heap-cho-phong-van).
::::

## Xem minh hoạ trực quan

**Ý chính:** nhập một mảng và xem từng bước chia, gộp, phân hoạch giúp nhớ thuật toán lâu hơn đọc code.

- Merge sort: <https://www.hackerearth.com/practice/algorithms/sorting/merge-sort/visualize/>
- Quick sort: <https://www.hackerearth.com/practice/algorithms/sorting/quick-sort/visualize/>

## Bài tập

### Bài 1: Live coding "Sort an Array"

Đề (LeetCode 912): cho mảng số nguyên, trả về mảng tăng dần, **không** dùng hàm sort có sẵn, thời gian O(n log n), bộ nhớ phụ càng ít càng tốt. Kích thước tới 5·10⁴, giá trị trong `[-5·10⁴, 5·10⁴]`.

::::deep[Lời giải Bài 1: merge sort, quick sort 3 đường, counting sort]
**Lời giải 1: merge sort** (code ở mục 1.3).

```java
public int[] sortArray(int[] nums) {
    mergeSort(nums);
    return nums;
}
```

O(n log n) đảm bảo, O(n) bộ nhớ phụ. An toàn nhất khi đề có test cố tình đánh vào worst case.

**Lời giải 2: quick sort 3 đường + pivot ngẫu nhiên** (code ở mục 2.3).

```java
public int[] sortArray(int[] nums) {
    quickSort3Way(nums, 0, nums.length - 1);
    return nums;
}
```

O(n log n) kỳ vọng, O(log n) stack kỳ vọng. Đề có test mảng đã sắp xếp và mảng nhiều phần tử trùng, nên quick sort pivot cố định hoặc Lomuto thuần bị **Time Limit Exceeded**. Đúng bài học của mục 2.3.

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
- Merge sort: đảm bảo O(n log n), tốn O(n) bộ nhớ phụ.
- Quick sort 3 đường + pivot ngẫu nhiên: chỉ O(log n) stack kỳ vọng, nhưng O(n log n) là kỳ vọng, không đảm bảo.
- Counting sort: O(n + k), nhanh nhất cho đề này, nhưng chỉ dùng được vì miền giá trị nhỏ và biết trước.

Nói được trade-off này trong phỏng vấn là điểm cộng.
:::

Mình đã chạy merge sort và hai bản quick sort với 2.000 mảng ngẫu nhiên (đối chiếu với `Arrays.sort`), mảng một triệu phần tử đã sắp xếp và mảng một triệu phần tử giống hệt nhau.
::::

### Bài 2: Sắp xếp theo nhiều khoá

Đề: cho danh sách nhân viên `(department, salary, name)`, sắp xếp theo phòng ban tăng dần, cùng phòng thì lương giảm dần, cùng lương thì theo tên.

::::deep[Lời giải Bài 2]
```java
record Employee(String department, long salary, String name) {}

employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary, Comparator.reverseOrder())
        .thenComparing(Employee::name, Comparator.nullsLast(Comparator.naturalOrder())));
```
::::

:::pitfall[`.reversed()` ở cuối chuỗi comparator đảo toàn bộ chuỗi, không chỉ khoá cuối]{level=mid}
Muốn đảo **chỉ** khoá lương, dùng `thenComparing(keyExtractor, Comparator.reverseOrder())`. Gọi `.reversed()` ở cuối chuỗi sẽ đảo **toàn bộ** comparator phía trước, một lỗi rất hay gặp.
:::

## Ghi nhớ

- [ ] Merge sort luôn O(n log n); chi tiết nào làm nó stable.
- [ ] Khi nào quick sort rơi vào O(n²), chống thế nào.
- [ ] Giới hạn Ω(n log n); vì sao counting sort vượt qua.
- [ ] `Arrays.sort` cho primitive khác object ra sao, vì sao.
- [ ] Comparator nguy hiểm: `a - b`, vi phạm contract, `null`.
- [ ] Sort ở nơi dữ liệu nằm.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| divide and conquer | /dɪˈvaɪd ənd ˈkɑːŋkər/ | chia để trị | "Both merge sort and quicksort are divide-and-conquer algorithms." |
| merge | /mɜːrdʒ/ | gộp | "Merging two sorted halves takes linear time." |
| pivot | /ˈpɪvət/ | phần tử chốt | "A random pivot makes the worst case very unlikely." |
| partition | /pɑːrˈtɪʃən/ | phân hoạch | "After partitioning, the pivot is in its final position." |
| three-way partitioning | /θriː weɪ pɑːrˈtɪʃənɪŋ/ | phân hoạch ba đường | "Three-way partitioning handles lots of duplicate keys." |
| recursion depth | /rɪˈkɜːrʒən dɛpθ/ | độ sâu đệ quy | "Recursing into the smaller side bounds the recursion depth to log n." |
| run | /rʌn/ | đoạn đã có thứ tự | "TimSort detects natural runs in the input." |
| lower bound | /ˈloʊər baʊnd/ | cận dưới | "Comparison sorts have an n log n lower bound." |
| external sort | /ɪkˈstɜːrnəl sɔːrt/ | sắp xếp ngoài | "For data larger than RAM we'd use an external merge sort." |
| k-way merge | /keɪ weɪ mɜːrdʒ/ | gộp k đường | "A k-way merge uses a min-heap over the heads of each run." |
| comparator contract | /kəmˈpærətər ˈkɑːntrækt/ | ràng buộc của comparator | "Breaking the comparator contract can make TimSort throw." |
| top-k | /tɑːp keɪ/ | k phần tử lớn nhất | "For top-k we don't need a full sort, just a bounded heap." |
