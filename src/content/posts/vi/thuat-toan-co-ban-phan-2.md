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

Với một triệu phần tử, các thuật toán O(n²) ở [phần 1](/posts/thuat-toan-co-ban) cần khoảng 10¹² phép tính, chạy cả tiếng. Bài này dùng **chia để trị** (divide and conquer: chia bài toán nhỏ ra, giải bằng [đệ quy](/posts/de-quy-va-tim-kiem-nhi-phan), rồi kết hợp) để đưa về **O(n log n)** với merge sort và quick sort. Đọc xong, bạn biết `Arrays.sort`/`Collections.sort` thực sự dùng thuật toán gì và tránh được các bẫy khi viết `Comparator`.

:::summary
- Merge sort: chia đôi, sort từng nửa, gộp. O(n log n) mọi trường hợp, stable, tốn O(n) bộ nhớ phụ.
- Quick sort: chọn pivot, phân hoạch, đệ quy hai bên. In-place, thường nhanh nhất trên thực tế, không stable.
- Bẫy số 1 của quick sort: pivot cố định trên mảng đã sắp xếp, hoặc Lomuto trên mảng toàn phần tử trùng, đều ra O(n²).
- Chống worst case: pivot ngẫu nhiên, phân hoạch 3 đường, đệ quy vào nửa nhỏ, introsort (chuyển sang heap sort).
- Sort dựa trên so sánh cần ít nhất Ω(n log n); counting/radix sort vượt qua vì không so sánh.
- Java: primitive dùng Dual-Pivot Quicksort (không cần stable), object dùng TimSort (stable, O(n) khi đã sắp xếp).
- Comparator: đừng dùng `a - b` (tràn số); vi phạm contract làm TimSort ném `IllegalArgumentException`. Ở backend, sort ở nơi dữ liệu nằm.

**Hình dung:** merge sort như gộp hai chồng bài đã xếp, mỗi lần lật lá nhỏ hơn; quick sort như xếp hàng quanh một bạn làm mốc, thấp hơn đứng trái, cao hơn đứng phải.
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

**Ý chính:** sắp xếp từng nửa rồi gộp hai nửa đã có thứ tự bằng hai con trỏ. Phần việc nặng nằm ở bước gộp; đổi lại thời gian luôn là O(n log n) và thuật toán stable.

### 1.1. Ý tưởng

1. Chia đôi danh sách.
2. Sắp xếp từng nửa bằng đệ quy. Base case là đoạn 0 hoặc 1 phần tử, vốn đã có thứ tự.
3. Gộp hai nửa đã sắp xếp thành một.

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

Hai con trỏ `i`, `j` đứng ở đầu mỗi nửa. Mỗi bước lấy phần tử nhỏ hơn đưa vào kết quả rồi tiến con trỏ đó; một nửa hết thì chép nốt nửa kia. Mỗi phần tử được đụng một lần, nên gộp `n` phần tử tốn O(n).

Ví dụ gộp `[3, 27, 38, 43]` và `[9, 10, 82]`: lấy 3, 9, 10, 27, 38, 43; nửa trái hết thì chép nốt 82.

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

Ba chi tiết là điểm cộng khi phỏng vấn:

- **Cấp phát buffer một lần.** Tạo mảng tạm mới ở mỗi lần gộp sinh ra O(n log n) rác cho GC.
- **Bỏ qua bước gộp** khi `a[mid] <= a[mid + 1]`: mảng đã sắp xếp chỉ tốn O(n).
- **So sánh bằng `<=`** để khi bằng nhau thì lấy bên trái trước. Đó là thứ làm merge sort **stable** (giữ nguyên thứ tự của các phần tử bằng nhau).

### 1.4. Độ phức tạp

`T(n) = 2·T(n/2) + c·n`: hai bài con một nửa, cộng chi phí gộp tuyến tính. Cây đệ quy có **log₂ n tầng**, mỗi tầng tổng độ dài các đoạn cần gộp là `n`, nên tổng là **O(n log n)**.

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
| Bộ nhớ phụ | O(n) buffer + O(log n) stack đệ quy |
| Stable | Có |
| In-place | Không (với mảng) |

### 1.5. Merge sort ngoài sách vở

- **Linked list:** không cần truy cập ngẫu nhiên, gộp chỉ là nối lại con trỏ nên không cần buffer O(n). Ví dụ điển hình: bài "Sort List" trên LeetCode.
- **Song song hoá:** hai nửa độc lập nên dễ chạy song song; `Arrays.parallelSort` dựa trên ý này (mục 4.3).

:::til[Database dùng external merge sort khi `ORDER BY` tràn bộ nhớ sort]{level=senior}
**External sort** dùng khi dữ liệu lớn hơn RAM, ví dụ file log 100 GB. Chia thành các khối vừa bộ nhớ, sort từng khối, ghi ra đĩa, rồi **gộp k đường** (k-way merge) bằng một `PriorityQueue` chứa phần tử đầu của mỗi khối.

Database làm đúng như vậy khi kết quả `ORDER BY` không vừa `work_mem` (PostgreSQL) hoặc `sort_buffer_size` (MySQL): `EXPLAIN ANALYZE` hiện "external merge".
:::

## 2. Quick sort

**Ý chính:** chọn một pivot (phần tử chốt), dồn phần tử nhỏ hơn sang trái, lớn hơn sang phải, rồi đệ quy hai bên. Nhanh và in-place, nhưng pivot tệ làm nó rơi vào O(n²), nên cái cần học là cách chống worst case.

### 2.1. Ý tưởng

1. Chọn **pivot** X.
2. **Phân hoạch (partition):** nhỏ hơn X sang trái, lớn hơn X sang phải. X giờ nằm đúng vị trí K của nó trong mảng đã sắp xếp.
3. Đệ quy đoạn trái K và đoạn phải K. Không cần bước gộp.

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

Lomuto partition: một con trỏ quét từ trái sang, gặp phần tử nhỏ hơn pivot thì dồn về đầu đoạn.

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

Pivot chia mảng tương đối cân thì có log n tầng, mỗi tầng O(n): trung bình **O(n log n)** như merge sort. Slide chỉ nói lướt, nhưng phỏng vấn senior chắc chắn hỏi: **làm sao tránh worst case?**

:::pitfall[Quick sort với pivot cố định suy biến O(n²) trên mảng đã sắp xếp]{level=mid}
Nếu lần nào pivot cũng là phần tử **nhỏ nhất hoặc lớn nhất**, mỗi lần chỉ bớt một phần tử: `n + (n-1) + ... + 1 = O(n²)`. Kinh điển: luôn lấy phần tử đầu hoặc cuối làm pivot trên mảng **đã sắp xếp**. Dữ liệu thật hay đã sắp xếp một phần (ID tăng dần, timestamp...).
:::

| Vấn đề | Cách xử lý |
| --- | --- |
| Pivot tệ trên dữ liệu đã sắp xếp | **Pivot ngẫu nhiên** (worst case còn nhưng xác suất cực nhỏ) hoặc **median-of-three** (trung vị của đầu, giữa, cuối) |
| Nhiều phần tử trùng nhau | **Phân hoạch 3 đường** (Dutch national flag): `< pivot`, `= pivot`, `> pivot`; đoạn bằng pivot khỏi sort tiếp |
| Stack đệ quy sâu O(n) khi chia lệch | **Đệ quy vào nửa nhỏ**, lặp với nửa lớn: độ sâu luôn ≤ log₂ n |
| Kẻ tấn công cố tình tạo input xấu | **Introsort**: vượt độ sâu ~2·log n thì chuyển sang heap sort, đảm bảo O(n log n) |
| Đoạn nhỏ, overhead đệ quy lớn | Dưới vài chục phần tử thì chuyển sang **insertion sort** |

:::pitfall[Lomuto partition suy biến O(n²) khi mọi phần tử bằng nhau]{level=mid}
Kể cả với pivot ngẫu nhiên, Lomuto trên mảng **toàn phần tử bằng nhau** vẫn O(n²), vì mọi phần tử dồn về một phía. Phân hoạch 3 đường sửa được:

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

Với một triệu phần tử giống hệt nhau, bản này chạy một lượt O(n) là xong (mình đã thử).
:::

::::deep[Hoare partition so với Lomuto]
:::tradeoff[Hoare partition vs Lomuto partition]{level=senior}
**Hoare partition** là cách nguyên bản của Tony Hoare: hai con trỏ chạy từ hai đầu vào giữa, đổi chỗ các cặp sai phía. Nó swap ít hơn Lomuto khoảng 3 lần và xử lý phần tử trùng tốt hơn. Đổi lại dễ viết sai hơn: vị trí trả về không phải vị trí cuối của pivot.

Lomuto dễ viết và dễ chứng minh đúng hơn, nhưng suy biến khi có nhiều phần tử trùng.
:::
::::

### 2.4. Tính chất

| | Quick sort |
| --- | --- |
| Trung bình | O(n log n) |
| Xấu nhất | O(n²) (introsort: O(n log n)) |
| Bộ nhớ phụ | O(log n) stack nếu đệ quy vào nửa nhỏ; O(n) nếu cài ngây thơ |
| Stable | Không |
| In-place | Có |

:::tradeoff[Quick sort vs merge sort trên thực tế]{level=mid}
Cùng O(n log n) nhưng quick sort thường **nhanh hơn** trên thực tế: sắp xếp tại chỗ, không chép qua lại buffer, vòng lặp quét tuần tự thân thiện với cache, hằng số nhỏ. Đổi lại nó không stable và có worst case O(n²).

Merge sort tốn O(n) bộ nhớ phụ nhưng stable và đảm bảo O(n log n). Chọn nó khi cần stable, cần thời gian đảm bảo, hoặc sort linked list / external sort.
:::

## 3. So sánh các thuật toán sắp xếp

**Ý chính:** không có thuật toán sắp xếp dựa trên so sánh nào nhanh hơn Ω(n log n) ở trường hợp xấu nhất. Chọn thuật toán là chọn giữa stable, bộ nhớ phụ và độ ổn định của thời gian chạy.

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

**Vì sao là Ω(n log n):** có `n!` hoán vị, mỗi phép so sánh cho 1 bit thông tin, nên cần ít nhất `log₂(n!) ≈ n log₂ n` phép so sánh. Counting sort và radix sort "phá" được giới hạn này vì chúng dùng thẳng giá trị khoá làm chỉ số mảng, không so sánh.

## 4. Java thực sự sắp xếp như thế nào

**Ý chính:** `Arrays.sort` với mảng primitive dùng Dual-Pivot Quicksort; với object (`Arrays.sort(Object[])`, `Collections.sort`, `List.sort`) dùng TimSort. Lý do: primitive không cần stable, object thì cần. Đây là phần đáng giá nhất cho phỏng vấn Java.

### 4.1. `Arrays.sort` với mảng primitive: Dual-Pivot Quicksort

- Từ **Java 7**, `Arrays.sort(int[])` (và `long[]`, `double[]`...) dùng **Dual-Pivot Quicksort** của Vladimir Yaroslavskiy. Nó chọn **hai** pivot `P1 ≤ P2`, chia mảng làm ba phần `< P1`, `P1..P2`, `> P2`. Nhanh hơn quick sort một pivot, chủ yếu vì ít lần đọc bộ nhớ hơn.
- Từ **Java 14** worst case được đảm bảo O(n log n) (chi tiết trong khối gấp bên dưới).
- **Không stable**, nhưng với primitive điều đó không quan trọng: hai số `5` giống hệt nhau, không ai phân biệt được cái nào đứng trước.

::::deep[Java 14 viết lại Dual-Pivot Quicksort]
:::til[`Arrays.sort` cho primitive được viết lại ở Java 14 với worst case O(n log n)]{level=senior}
Từ **Java 14** (JDK-8226297), Dual-Pivot Quicksort trong `Arrays.sort(int[])` được viết lại:

- insertion sort cho đoạn rất nhỏ;
- phát hiện và **gộp các run** đã có thứ tự sẵn, nên dữ liệu gần sắp xếp chạy rất nhanh;
- **chuyển sang heap sort** khi đệ quy quá sâu, nên worst case là **O(n log n)**.

Với `byte[]`, `char[]`, `short[]` đủ lớn thì dùng **counting sort**.
:::
::::

### 4.2. `Arrays.sort(Object[])`, `Collections.sort`, `List.sort`: TimSort

**TimSort** (Java dùng từ **Java 7**, mượn từ Python của Tim Peters) là thuật toán lai giữa merge sort và insertion sort:

1. Quét mảng tìm các **run**: đoạn đã tăng dần sẵn (đoạn giảm dần thì đảo lại).
2. Run ngắn hơn **minrun** (JDK khoảng 16 tới 32; Python 32 tới 64) thì kéo dài bằng **binary insertion sort**.
3. **Gộp** các run theo quy tắc trên một stack để luôn cân bằng. Khi một run liên tục "thắng" thì dùng **galloping** (tìm theo bước nhảy mũ 1, 2, 4, 8...).

Kết quả: **stable**, tốt nhất **O(n)** với dữ liệu đã sắp xếp, xấu nhất **O(n log n)**, bộ nhớ phụ tối đa n/2 tham chiếu.

:::tradeoff[Vì sao Java sort primitive bằng quick sort nhưng object bằng TimSort]{level=mid}
Object có danh tính và nhiều trường, nên **phải stable**. Sắp xếp đơn hàng theo khách hàng sau khi đã sắp xếp theo số tiền, bạn muốn trong cùng khách hàng thứ tự theo số tiền vẫn giữ.

Primitive dùng quick sort: nhanh, in-place, không stable nhưng hai giá trị bằng nhau không phân biệt được. Object dùng TimSort: stable, đổi lại tốn tới n/2 tham chiếu bộ nhớ phụ.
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

- `List.of(...)` là bất biến nên `sort` ném `UnsupportedOperationException`; vì vậy ví dụ trên bọc trong `new ArrayList<>(...)`.

:::til[`Collections.sort` trên `LinkedList` vẫn là O(n log n)]{level=mid}
`Collections.sort(list)` chỉ gọi `list.sort(null)`. `ArrayList.sort` sắp xếp thẳng trên mảng bên trong. `List.sort` mặc định chép ra mảng, sort, rồi ghi ngược lại qua `ListIterator`, nên sort `LinkedList` vẫn O(n log n), không phải thảm hoạ.
:::

### 4.3. `Arrays.parallelSort`

Chỉ có lợi với mảng lớn khi máy còn core rảnh; trong web service nó tranh tài nguyên với cả ứng dụng.

::::deep[Ngưỡng song song và ForkJoin common pool]
:::pitfall[`Arrays.parallelSort` dùng chung ForkJoin common pool với cả ứng dụng]{level=senior}
`Arrays.parallelSort` chia mảng thành các khối, sort song song trên **ForkJoin common pool**, rồi gộp. Chỉ thực sự song song khi mảng lớn hơn ngưỡng 8192 phần tử (`1 << 13`); nhỏ hơn thì gọi `Arrays.sort` bình thường.

Common pool được **chia sẻ** với `parallelStream` và `CompletableFuture` mặc định. Sort song song trong request handler vì vậy có thể tranh tài nguyên với phần còn lại của ứng dụng.
:::
::::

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
**Bẫy 2: vi phạm contract.** Comparator phải đối xứng (`sgn(compare(a,b)) == -sgn(compare(b,a))`), bắc cầu, và không đổi kết quả trong lúc sort. Ví dụ vi phạm: so sánh theo giá trị random, theo thời gian hiện tại, hay so sánh `double` có `NaN` bằng `<`/`>`.

Khi đó TimSort có thể ném `IllegalArgumentException: Comparison method violates its general contract!`. Lỗi thường **chỉ lộ ra trên production** với dữ liệu đủ lớn: TimSort chỉ phát hiện mâu thuẫn ở vài nhánh của bước gộp, và các nhánh đó chỉ chạy khi run đủ dài.
:::

:::pitfall[Comparator thứ tự tự nhiên ném `NullPointerException` khi gặp `null`]{level=junior}
**Bẫy 3: `null`.** Comparator tự nhiên ném `NullPointerException` khi gặp `null`. Dùng `Comparator.nullsFirst(...)` hoặc `nullsLast(...)`.
:::

:::pitfall[`BigDecimal.compareTo` không nhất quán với `equals`]{level=mid}
**Bẫy 4: `compareTo` không nhất quán với `equals`.** `new BigDecimal("1.0")` và `new BigDecimal("1.00")` có `compareTo == 0` nhưng `equals == false`. `TreeSet` chỉ giữ một; `HashSet` giữ cả hai.
:::

### 4.5. Sort ở database hay ở ứng dụng?

:::tradeoff[Sort ở database hay ở ứng dụng]{level=mid}
Quy tắc thực tế: **sort ở nơi dữ liệu nằm**. `ORDER BY created_at DESC LIMIT 20` có index trên `created_at` thì database chỉ đọc 20 dòng theo thứ tự index, không sort gì cả. Kéo 1 triệu dòng lên ứng dụng để `list.sort(...)` tốn mạng, tốn heap, tạo áp lực GC.

Chỉ sort ở ứng dụng khi dữ liệu đã sẵn trong bộ nhớ, hoặc thứ tự phụ thuộc logic không viết được bằng SQL. Cần "top K" trong luồng dữ liệu lớn thì dùng `PriorityQueue` kích thước K, O(n log K), thay vì sort toàn bộ. Top-K, gộp K danh sách đã sắp xếp và median của luồng bằng hai heap được luyện kỹ ở [bài luyện phỏng vấn cây và heap](/posts/cay-va-heap-cho-phong-van).
:::

## Xem minh hoạ trực quan

**Ý chính:** nhập một mảng và xem từng bước chia, gộp, phân hoạch giúp nhớ thuật toán lâu hơn đọc code.

- Merge sort: <https://www.hackerearth.com/practice/algorithms/sorting/merge-sort/visualize/>
- Quick sort: <https://www.hackerearth.com/practice/algorithms/sorting/quick-sort/visualize/>

## Bài tập

### Bài 1: Live coding "Sort an Array"

Đề (diễn đạt lại, LeetCode 912): cho mảng số nguyên, trả về mảng tăng dần, **không** dùng hàm sort có sẵn, thời gian O(n log n), bộ nhớ phụ càng ít càng tốt. Kích thước tới 5·10⁴, giá trị trong `[-5·10⁴, 5·10⁴]`.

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

### Bài 2 (tự đặt): Sắp xếp theo nhiều khoá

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

- Giải thích được vì sao merge sort luôn O(n log n) bằng cây đệ quy, và chi tiết nào làm nó stable.
- Kể được các trường hợp quick sort rơi vào O(n²) và cách chống từng trường hợp.
- Giải thích được giới hạn Ω(n log n) và vì sao counting sort vượt qua được.
- Biết `Arrays.sort` dùng thuật toán gì cho primitive và cho object, và vì sao khác nhau.
- Nhận ra được comparator nguy hiểm (`a - b`, vi phạm contract, `null`) và biết khi nào nên sort ở database.

## Câu hỏi phỏng vấn

### Junior

:::interview[Merge sort hoạt động thế nào? Độ phức tạp?]{level=junior}
**Chia đôi, sort đệ quy từng nửa, gộp bằng hai con trỏ; O(n log n) trong mọi trường hợp.**

Có log n tầng, mỗi tầng gộp tốn O(n). Cần O(n) bộ nhớ phụ và là stable.
:::

:::interview[Quick sort hoạt động thế nào? Khi nào rơi vào O(n²)?]{level=junior}
**Chọn pivot, phân hoạch nhỏ sang trái lớn sang phải, rồi đệ quy hai bên. Rơi vào O(n²) khi pivot liên tục là min hoặc max.**

Sau phân hoạch pivot nằm đúng chỗ. Ví dụ worst case: lấy phần tử đầu làm pivot trên mảng đã sắp xếp.
:::

:::interview[Merge sort và quick sort khác nhau ở đâu?]{level=junior}
**Merge sort chia dễ, gộp khó; quick sort chia khó (partition), không cần gộp.**

Merge sort stable, đảm bảo O(n log n), tốn O(n) bộ nhớ. Quick sort in-place, thường nhanh hơn trên thực tế, không stable, worst case O(n²).
:::

### Mid

:::interview[Làm sao tránh worst case của quick sort?]{level=mid}
**Pivot ngẫu nhiên hoặc median-of-three, cộng introsort để đảm bảo O(n log n).**

- Phân hoạch 3 đường khi có nhiều phần tử trùng.
- Đệ quy vào nửa nhỏ để giới hạn stack O(log n).
- Theo kiểu introsort, chuyển sang heap sort khi đệ quy quá sâu.
:::

:::interview[Arrays.sort(int[]) và Arrays.sort(Object[]) dùng thuật toán gì? Vì sao khác nhau?]{level=mid}
**Primitive dùng Dual-Pivot Quicksort, object dùng TimSort, vì object cần stable còn primitive thì không.**

Dual-Pivot Quicksort có từ Java 7, viết lại ở Java 14 với fallback heap sort. Primitive bằng nhau không phân biệt được, nên chọn thuật toán nhanh và in-place. Object có nhiều trường và người dùng hay sort nhiều lần theo các khoá khác nhau.
:::

:::interview[Vì sao `(a, b) -> a - b` là comparator nguy hiểm?]{level=mid}
**Phép trừ có thể tràn số, làm comparator trả sai dấu.**

`Integer.MIN_VALUE - 1` thành số dương, nên kết quả sort sai hoặc TimSort ném "Comparison method violates its general contract!". Dùng `Integer.compare` hoặc `Comparator.comparingInt`.
:::

:::interview[Giới hạn dưới của sắp xếp dựa trên so sánh là gì? Counting sort vượt qua bằng cách nào?]{level=mid}
**Ω(n log n); counting sort không so sánh mà dùng giá trị khoá làm chỉ số, nên đạt O(n + k).**

Phải phân biệt n! hoán vị, mỗi phép so sánh cho 1 bit, cần log₂(n!) ≈ n log n phép. Counting/radix sort chỉ áp dụng cho khoá nguyên trong miền nhỏ (hoặc chia được thành chữ số).
:::

### Senior

:::interview[TimSort hoạt động thế nào và vì sao nó hợp với dữ liệu thật?]{level=senior}
**TimSort tìm các run đã có thứ tự rồi gộp chúng; dữ liệu thật thường đã có thứ tự cục bộ nên nó gần O(n).**

Run giảm dần thì đảo lại; run ngắn được kéo dài tới minrun bằng binary insertion sort. Các run được gộp theo bất biến trên một stack để luôn cân bằng; khi một phía thắng liên tục thì chuyển sang galloping. Dữ liệu append theo thời gian hay list gần sắp xếp chạy gần O(n), mà vẫn đảm bảo O(n log n) và stable.
:::

:::interview[Cần sắp xếp file 100 GB trên máy 8 GB RAM. Làm thế nào?]{level=senior}
**External merge sort: sort từng khối vừa RAM ra file tạm, rồi k-way merge bằng min-heap.**

- Đọc khối ~1 GB, sort trong bộ nhớ, ghi ra file tạm (khoảng 100 run).
- Mở tất cả run, `PriorityQueue` giữ phần tử đầu mỗi run; lấy min ghi ra output, nạp phần tử kế tiếp của run đó.
- Đọc/ghi tuần tự với buffer lớn. Quá nhiều run thì gộp nhiều lượt.

Database cũng xử lý ORDER BY tràn bộ nhớ sort theo cách này.
:::

:::interview[Lỗi "Comparison method violates its general contract!" là gì và debug thế nào?]{level=senior}
**TimSort phát hiện comparator không nhất quán: không đối xứng, không bắc cầu, hoặc kết quả đổi trong lúc sort.**

- Nguyên nhân hay gặp: phép trừ bị tràn, xử lý `null`/`NaN` sai, so sánh dữ liệu bị luồng khác sửa đồng thời, comparator dựa trên thời gian/random.
- Chỉ lộ ra với dữ liệu đủ lớn nên thường thấy ở production.
- Sửa: viết bằng `Comparator.comparing...`, kiểm tra contract bằng property-based test, sort trên snapshot bất biến.

Flag `java.util.Arrays.useLegacyMergeSort` chỉ che giấu lỗi, không sửa.
:::

:::interview[Có nên dùng Arrays.parallelSort trong một web service không?]{level=senior}
**Thường là không; nó chạy trên ForkJoin common pool dùng chung, nên dưới tải cao có thể làm tăng latency của request khác.**

Chỉ có lợi với mảng rất lớn (vượt xa ngưỡng 8192) và khi máy còn core rảnh. Service nhiều request đồng thời thì core vốn đã bận, sort tuần tự thường tốt hơn; job batch thì parallelSort hợp lý. Luôn đo bằng benchmark.
:::

:::interview[Cần lấy top 100 sản phẩm bán chạy nhất từ luồng 10 triệu bản ghi. Có cần sort toàn bộ không?]{level=senior}
**Không. Dùng min-heap kích thước 100: O(n log k) thời gian, O(k) bộ nhớ, chạy được dạng streaming.**

Duyệt từng bản ghi, lớn hơn đỉnh heap thì thay đỉnh. Dữ liệu trong DB thì `ORDER BY sales DESC LIMIT 100` với index phù hợp. Toàn bộ dữ liệu đã nằm trong mảng thì quickselect cho O(n) trung bình.
:::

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

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
