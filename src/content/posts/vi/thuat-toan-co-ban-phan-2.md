---
title: "Thuật toán cơ bản: Merge sort, Quick sort và cách Java thực sự sắp xếp"
description: "Một quick sort tự viết chết vì StackOverflowError đúng lúc dữ liệu đã được sắp sẵn. Từ đó xem merge sort và quick sort khác nhau ở đâu, Arrays.sort của Java chọn cái nào, và vì sao comparator viết ẩu chỉ hỏng trên production."
date: 2026-11-17
area: dsa
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [merge-sort, quicksort, timsort, dual-pivot-quicksort, comparator, external-sort]
---

> Cụm bài **Thuật toán cơ bản**: [1. Big-O và sắp xếp O(n²)](/posts/thuat-toan-co-ban) · [2. Đệ quy và tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan) · **3. Merge sort, quick sort**

:::summary
Quick sort nhanh nhưng chọn phần tử chốt cố định thì gặp dữ liệu đã sắp là hỏng, merge sort thì lúc nào cũng đều đều và giữ được thứ tự của phần tử bằng nhau. Đi làm thì cứ gọi `sort` có sẵn. Việc của bạn là viết comparator cho đúng, vì comparator sai thường qua hết test nhỏ rồi mới hỏng ở dữ liệu lớn.
:::

::::sheet
### Chia để trị trong merge sort và quick sort
**Chia để trị** là chia bài toán thành phần nhỏ, giải đệ quy rồi kết hợp lại.

- Merge sort chia đơn giản, việc chính nằm ở bước gộp
- Quick sort tốn công phân hoạch, không cần gộp
- Cả hai trung bình là O(n log n)

### Merge sort luôn chạy O(n log n)
Merge sort chia đôi mảng, sắp từng nửa rồi gộp bằng hai con trỏ. Cây đệ quy có log n tầng, mỗi tầng gộp tốn O(n).

```mermaid
flowchart TD
  A["38 27 43 3"] --> B["38 27"]
  A --> C["43 3"]
  B --> D["27 38"]
  C --> E["3 43"]
  D --> F["gộp: 3 27 38 43"]
  E --> F
```

### Quick sort và cách chọn pivot
Quick sort dồn số nhỏ hơn **pivot** sang trái, số lớn hơn sang phải, rồi đệ quy hai bên. Pivot tệ làm nó thành O(n²).

| Vấn đề | Cách chống |
| --- | --- |
| Pivot cố định, mảng đã sắp | Pivot ngẫu nhiên, median-of-three |
| Nhiều phần tử trùng | Phân hoạch 3 đường |
| Stack đệ quy sâu | Đệ quy nửa nhỏ, lặp nửa lớn |
| Input cố tình xấu | Chuyển sang heap sort (introsort) |

### So sánh merge, quick, counting sort và TimSort
Sắp xếp bằng so sánh cần ít nhất Ω(n log n) phép so. Counting sort nhanh hơn được vì dùng giá trị làm chỉ số mảng.

| Thuật toán | Xấu nhất | Stable |
| --- | --- | --- |
| Merge | O(n log n), tốn O(n) | Có |
| Quick | O(n²) | Không |
| Counting | O(n + k), khoá nhỏ | Có |
| TimSort | O(n log n), tốt nhất O(n) | Có |

### Java dùng Dual-Pivot Quicksort và TimSort
Mảng kiểu nguyên thuỷ dùng Dual-Pivot Quicksort vì không cần giữ thứ tự các số bằng nhau. Object dùng **TimSort**, một thuật toán **stable**.

```java
// Arrays.sort(int[]): Dual-Pivot Quicksort
// List.sort, Collections.sort: TimSort
orders.sort(Comparator
    .comparing(Order::customer)
    .thenComparingInt(Order::amount));
```

### Viết Comparator đúng và sắp xếp trong database
`Comparator` phải nhất quán, a đứng trước b thì b phải đứng sau a. Dữ liệu trong database nên sắp bằng `ORDER BY` có index.

- `(x, y) -> x - y` có thể tràn số, hãy dùng `Integer.compare`
- Comparator sai có thể làm TimSort ném `IllegalArgumentException`
- Khoá có thể `null` thì dùng `nullsFirst` hoặc `nullsLast`
- Lấy top K bằng `PriorityQueue` cỡ K, tốn O(n log K)

### Ghi nhớ
- Merge sort stable vì gặp số bằng nhau thì lấy bên trái.
- Quick sort thường nhanh vì không cần mảng phụ và tận dụng tốt cache.
### Điểm phỏng vấn
- Tránh O(n²) của quick sort thế nào? → Chọn pivot ngẫu nhiên và phân hoạch 3 đường.
- Vì sao Java sắp primitive và object khác nhau? → Object cần stable, primitive thì không.
- Vì sao `a - b` nguy hiểm? → Phép trừ có thể tràn số và trả sai dấu.
### Lỗi thường gặp
- Phân hoạch Lomuto trên mảng toàn số trùng vẫn O(n²), dù pivot ngẫu nhiên.
- `.reversed()` ở cuối đảo mọi khoá, không chỉ khoá cuối.
- Gọi `sort` trên `List.of(...)` sẽ ném `UnsupportedOperationException`.
::::

Một job sắp 1 triệu đơn hàng theo id bằng quick sort tự viết, lấy phần tử cuối làm chốt. Test với mảng ngẫu nhiên đều chạy tốt. Đêm đầu trên production, dữ liệu đọc từ database ra đã theo thứ tự id sẵn. Dựng lại ca này trên JDK 25 thì chạy hơn 3 giây, xuống tới tầng đệ quy thứ 24.700 rồi `StackOverflowError`.

## Quick sort thành O(n²) khi pivot cố định gặp mảng đã sắp

**Quick sort nhanh khi chốt chia mảng làm đôi. Chốt cố định gặp mảng đã sắp thì mỗi lượt chỉ bớt được một phần tử.**

Quick sort chọn một phần tử làm chốt (pivot), dồn số nhỏ hơn sang trái, lớn hơn sang phải, rồi làm tiếp với hai bên.

| Chốt rơi vào | Số tầng | Độ phức tạp |
| --- | --- | --- |
| Khoảng giữa | Khoảng 20 với một triệu phần tử | O(n log n) |
| Cuối mảng đã sắp | n | O(n²) |

Mảng nhiều số trùng cũng thành O(n²) với cách chia đơn giản. Cách sửa là chọn chốt ngẫu nhiên và gom những số bằng chốt vào giữa:

```java
static void quickSort3Way(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int pivot = a[ThreadLocalRandom.current().nextInt(lo, hi + 1)];   // pivot ngẫu nhiên
    int lt = lo, i = lo, gt = hi;
    while (i <= gt) {
        if (a[i] < pivot) swap(a, lt++, i++);
        else if (a[i] > pivot) swap(a, i, gt--);
        else i++;                                                     // bằng pivot: để giữa
    }
    quickSort3Way(a, lo, lt - 1);
    quickSort3Way(a, gt + 1, hi);
}
```

Cũng một triệu số đã sắp đó, bản này xong trong khoảng 50 mili giây.

## Merge sort luôn O(n log n) và giữ thứ tự phần tử bằng nhau

**Merge sort chia đôi mảng bất kể giá trị bên trong nên luôn O(n log n), đổi lại cần thêm một mảng phụ cỡ n.**

```mermaid
flowchart TD
  A["38 27 43 3 9 82 10"] --> B["38 27 43 3"]
  A --> C["9 82 10"]
  B --> D["3 27 38 43"]
  C --> E["9 10 82"]
  D --> F["gộp: 3 9 10 27 38 43 82"]
  E --> F
```

Có khoảng log₂ n tầng, mỗi tầng một lượt đi qua mảng. Khi gộp, hai phần tử bằng nhau thì lấy bên trái trước, nên thứ tự ban đầu được giữ (ổn định, stable). Quick sort không có tính chất này.

Database cũng dùng merge sort khi `ORDER BY` không vừa bộ nhớ, PostgreSQL ghi `external merge` trong `EXPLAIN ANALYZE`. Thường một index đúng cột sẽ bỏ được bước sắp.

## Java dùng quick sort cho int[] và TimSort cho object

**Java chọn thuật toán theo kiểu dữ liệu: số nguyên thuỷ không cần giữ thứ tự khi bằng nhau, còn object thì cần.**

| | `Arrays.sort(int[])` | `List.sort`, `Arrays.sort(Object[])` |
| --- | --- | --- |
| Thuật toán | Quick sort hai chốt | TimSort, biến thể của merge sort |
| Ổn định | Không cần | Có, hai đơn cùng số tiền vẫn là hai đơn khác nhau |
| Điểm đáng nhớ | Từ Java 14 chuyển sang heap sort khi đệ quy quá sâu, xấu nhất vẫn O(n log n) | Dữ liệu gần như đã sắp chỉ tốn khoảng O(n) |

Hai hàm này đủ cho gần hết mọi việc. Quick sort tự viết chỉ để hiểu và để phỏng vấn.

## Comparator sai khi trừ hai số hoặc không nhất quán

**Comparator trừ hai số có thể tràn `int` và cho thứ tự sai mà không báo lỗi, nên hãy dùng `Integer.compare`.**

```java
Comparator<Integer> bad = (x, y) -> x - y;
bad.compare(Integer.MIN_VALUE, 1);              // 2147483647: báo MIN_VALUE > 1
Comparator<Integer> good = Integer::compare;
```

`comparingInt` và `comparingDouble` cũng tránh được lỗi này. Comparator còn phải nhất quán:

- a đứng trước b thì b phải đứng sau a, so lại vẫn ra kết quả đó.
- Đừng gọi giờ hiện tại hay số ngẫu nhiên bên trong.
- Có `null` thì bọc bằng `Comparator.nullsLast(...)`.

Vi phạm thì TimSort có thể ném `Comparison method violates its general contract!` như ở Bài 2, hoặc im lặng trả về thứ tự sai.

## Bài tập

### Bài 1: reversed() đảo cả chuỗi Comparator

Cần sắp nhân viên theo phòng ban tăng dần, cùng phòng thì lương cao trước, cùng lương thì theo tên. AI viết:

```java
employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary)
        .thenComparing(Employee::name)
        .reversed());
```

Kết quả sai thế nào, và sửa ra sao?

::::deep[Lời giải Bài 1]
`.reversed()` ở cuối đảo toàn bộ những gì đứng trước nó, nên phòng ban đi từ Z về A và tên cũng vậy. Chỉ có lương là đúng. Test cần ít nhất hai phòng ban và hai người cùng lương mới thấy.

Đảo riêng khoá lương:

```java
employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary, Comparator.reverseOrder())
        .thenComparing(Employee::name));
```
::::

### Bài 2: Lỗi Comparison method violates its general contract

Job xếp hạng ném `IllegalArgumentException: Comparison method violates its general contract!` với vài trăm nghìn dòng. Test 50 dòng luôn xanh. Comparator so `score` kiểu `double` bằng `a.score < b.score ? -1 : 1`. Vì sao, và sửa thế nào?

::::deep[Lời giải Bài 2]
Comparator này không bao giờ trả 0. Hai người cùng điểm thì so chiều nào cũng ra 1, tức là a đứng sau b và b cũng đứng sau a. Có `NaN` thì càng rối, vì mọi phép so với `NaN` đều là `false`.

TimSort không kiểm tra comparator, nó chỉ tình cờ phát hiện mâu thuẫn trong lúc gộp những đoạn dài. Mình thử với điểm từ 0 tới 99: 50 dòng thì 20 lần chạy không lần nào lỗi, 300.000 dòng thì lỗi cả 20 lần.

Sửa bằng `Comparator.comparingDouble(Item::score)`, nó xử lý cả bằng nhau lẫn `NaN`. Thêm một test nhiều dòng và nhiều điểm trùng nhau.
::::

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
