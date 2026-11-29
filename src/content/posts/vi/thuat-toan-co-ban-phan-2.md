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

Một triệu phần tử với thuật toán O(n²) ở [phần 1](/posts/thuat-toan-co-ban) cần khoảng 10¹² phép tính, chạy cả tiếng. **Chia để trị** (chia nhỏ, giải bằng [đệ quy](/posts/de-quy-va-tim-kiem-nhi-phan), rồi kết hợp) đưa về **O(n log n)**; rồi tới `Arrays.sort` và bẫy `Comparator`.

:::summary
```mermaid
flowchart TD
  A["38 27 43 3 9 82 10"] --> B["38 27 43 3"]
  A --> C["9 82 10"]
  B --> D["3 27 38 43"]
  C --> E["9 10 82"]
  D --> F["gộp: 3 9 10 27 38 43 82"]
  E --> F
```

- **Merge sort**: O(n log n) mọi trường hợp, **stable**, tốn O(n) bộ nhớ phụ.
- **Quick sort**: in-place, thường nhanh nhất, không stable; pivot cố định trên mảng đã sắp xếp là O(n²).
- Sort dựa trên so sánh cần ít nhất **Ω(n log n)**; counting/radix sort vượt qua vì không so sánh.
- Java: primitive dùng **Dual-Pivot Quicksort**, object dùng **TimSort** (stable, O(n) khi đã sắp xếp).
- Comparator: đừng dùng `a - b` (tràn số); vi phạm contract làm TimSort ném `IllegalArgumentException`.

**Đọc tiếp nếu:** bạn sắp live coding "sort an array".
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

## 1. Vấn đề

Một job sort 1 triệu đơn theo id bằng quick sort tự viết, pivot là phần tử cuối. Id đã tăng dần sẵn: mỗi lần phân hoạch chỉ bớt 1 phần tử, `n + (n-1) + ... + 1` phép so sánh, job chạy **hàng chục phút** rồi `StackOverflowError`.

## 2. Ý chính

**Merge sort**: chia đôi, sort từng nửa, rồi gộp bằng hai con trỏ (O(n) mỗi tầng, log₂ n tầng). So sánh bằng `<=` để phần tử bằng nhau lấy bên trái trước: đó là thứ làm nó stable. **Quick sort**: chọn pivot, đẩy nhỏ hơn sang trái, lớn hơn sang phải, đệ quy hai bên; không cần bước gộp.

| Thuật toán | Trung bình | Xấu nhất | Bộ nhớ phụ | Stable |
| --- | --- | --- | --- | --- |
| Insertion | O(n²) | O(n²) | O(1) | có; tốt cho mảng nhỏ, gần sắp xếp |
| Merge | O(n log n) | O(n log n) | O(n) | có |
| Quick | O(n log n) | O(n²) | O(log n) | không |
| Counting / Radix | O(n + k) | O(n + k) | O(n + k) | có |
| TimSort | O(n log n), tốt nhất O(n) | O(n log n) | O(n) | có |

Vì sao Ω(n log n): có `n!` hoán vị, mỗi phép so sánh cho 1 bit, nên cần ít nhất `log₂(n!) ≈ n log₂ n` phép so sánh.

### 2.1 Chống worst case của quick sort

| Vấn đề | Cách xử lý |
| --- | --- |
| Pivot tệ trên dữ liệu đã sắp xếp | pivot ngẫu nhiên hoặc median-of-three |
| Nhiều phần tử trùng (Lomuto suy biến O(n²)) | phân hoạch 3 đường: `<`, `=`, `>` pivot |
| Stack đệ quy sâu O(n) | đệ quy vào nửa nhỏ: độ sâu ≤ log₂ n |

### 2.2 Java thật sự sort thế nào?

| API | Thuật toán | Vì sao |
| --- | --- | --- |
| `Arrays.sort(int[])` | Dual-Pivot Quicksort, worst case O(n log n) từ Java 14 | primitive bằng nhau không phân biệt được, không cần stable |
| `Arrays.sort(Object[])`, `List.sort` | TimSort: tìm run có sẵn, gộp | object cần stable |

Sort ở nơi dữ liệu nằm: `ORDER BY ... LIMIT 20` có index chỉ đọc 20 dòng.

## 3. Trong Java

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
// 1 triệu phần tử đã sắp xếp: O(n log n); 1 triệu phần tử giống hệt: một lượt O(n)

Comparator<Integer> bad = (x, y) -> x - y;
bad.compare(Integer.MIN_VALUE, 1);              // 2147483647: báo MIN_VALUE > 1
Comparator<Integer> good = Integer::compare;
```

Ngôn ngữ khác: Python `sorted` dùng TimSort; Go `sort.Slice` không stable.

::::deep[Merge sort cho dữ liệu lớn hơn RAM]
Database dùng **external merge sort** khi `ORDER BY` không vừa `work_mem` (PostgreSQL) hay `sort_buffer_size` (MySQL): sort từng khối vừa bộ nhớ, ghi đĩa, rồi gộp k đường bằng một heap. `EXPLAIN ANALYZE` hiện "external merge" là dấu hiệu.

Merge sort còn hợp với linked list (không cần buffer O(n)) và dễ song song vì hai nửa độc lập. Khi viết tay, cấp phát buffer **một lần** cho mọi tầng, và bỏ bước gộp khi `a[mid] <= a[mid + 1]` để mảng đã sắp chỉ tốn O(n).
::::

## 4. Làm việc với AI

**Giao cho AI:** viết sort tay khi đề cấm hàm có sẵn, viết comparator nhiều khoá, sinh test với mảng đã sắp, mảng toàn phần tử trùng, mảng có `Integer.MIN_VALUE`.

**Tự kiểm trong code AI viết:**

- [ ] Quick sort có pivot ngẫu nhiên hoặc median-of-three, xử lý phần tử trùng.
- [ ] Comparator dùng `Integer.compare`, `comparingInt`, không `a - b`.
- [ ] Comparator không đọc giờ hiện tại hay giá trị ngẫu nhiên; `null` đi qua `nullsFirst`/`nullsLast`.
- [ ] Không kéo cả bảng lên để sort khi `ORDER BY ... LIMIT` làm được.

## 5. Bài tập

### Bài 1: Comparator nhiều khoá

Sắp nhân viên `(department, salary, name)` theo phòng ban tăng dần, cùng phòng thì lương giảm dần, cùng lương thì theo tên. AI viết:

```java
employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary)
        .thenComparing(Employee::name)
        .reversed());
```

Kết quả sai thế nào? Sửa.

::::deep[Lời giải Bài 1]
`.reversed()` ở cuối đảo **toàn bộ** chuỗi: phòng ban thành giảm dần, tên cũng giảm dần. Chỉ đảo khoá lương:

```java
employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary, Comparator.reverseOrder())
        .thenComparing(Employee::name));
```
::::

### Bài 2: Lỗi chỉ có trên production

Job xếp hạng ném `IllegalArgumentException: Comparison method violates its general contract!`, chỉ trên production với vài trăm nghìn dòng; test với 50 dòng luôn xanh. Comparator so `score` kiểu `double` bằng `a.score < b.score ? -1 : 1`. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
Comparator không bao giờ trả 0, nên `compare(a, b)` và `compare(b, a)` cùng là 1 khi hai score bằng nhau: vi phạm tính đối xứng. Với `NaN` thì mọi phép `<` là sai, phá luôn tính bắc cầu. TimSort chỉ phát hiện mâu thuẫn ở một vài nhánh gộp chạy khi run đủ dài, nên dữ liệu nhỏ không lộ.

Sửa: `Comparator.comparingDouble(Item::score)` (dùng `Double.compare`, xử lý cả `NaN` và `-0.0`). Thêm test với dữ liệu lớn có nhiều score trùng.
::::

## Tóm tắt

- Merge sort luôn O(n log n), stable nhờ `<=` khi gộp.
- Quick sort nhanh nhưng cần pivot ngẫu nhiên và phân hoạch 3 đường.
- Sort so sánh cần Ω(n log n); counting/radix vượt qua vì không so sánh.
- Java: primitive dùng Dual-Pivot Quicksort, object dùng TimSort.
- Comparator: không `a - b`, phải đối xứng và bắc cầu.

Đọc thêm: [Big-O và sắp xếp O(n²)](/posts/thuat-toan-co-ban).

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
