---
title: "Thuật toán cơ bản: Big-O và ba thuật toán sắp xếp O(n²)"
description: "Cách đo độ phức tạp bằng Big-O, cách đọc độ phức tạp từ vòng lặp, phép thử nhân đôi dữ liệu, và ba thuật toán sắp xếp insertion, bubble, selection: chạy thế nào, stable hay không, khi nào còn dùng."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [big-o, time-complexity, insertion-sort, bubble-sort, selection-sort, stable-sort]
---

Hai đoạn code cùng đúng có thể chênh nhau từ vài mili giây tới cả tiếng với một triệu bản ghi. Bài này đọc Big-O từ code, ước lượng chạy kịp không, và đi qua ba thuật toán sắp xếp cơ bản. [Phần 2](/posts/de-quy-va-tim-kiem-nhi-phan) là đệ quy và tìm kiếm nhị phân, [phần 3](/posts/thuat-toan-co-ban-phan-2) là merge sort, quick sort và cách Java sắp xếp; cấu trúc dữ liệu ở [Cấu trúc dữ liệu](/posts/cau-truc-du-lieu).

:::summary
- Big-O là cận trên của tốc độ tăng chi phí theo `n`: bỏ hằng số, chỉ giữ số hạng tăng nhanh nhất.
- Đọc từ code: nối tiếp thì **cộng**, lồng nhau thì **nhân**, vòng số lần cố định là hằng số, chia đôi mỗi bước là O(log n).
- Phép thử nhân đôi: `n` gấp đôi thì O(n) gấp đôi, O(n²) gấp bốn, O(log n) thêm một bước.
- Java làm khoảng 10⁸ phép đơn giản mỗi giây: O(n²) với `n = 10⁶` mất cỡ 3 tiếng.
- Insertion và bubble sort stable; selection sort không stable nhưng chỉ swap tối đa n - 1 lần.
- Chọn một trong ba thì chọn insertion sort: gần O(n) với dữ liệu gần sắp xếp, JDK dùng nó cho đoạn ngắn.
- Bẫy số 1: selection sort so với `a[i]` thay vì `a[min]`, nên sắp xếp sai.

**Hình dung:** Big-O giống hỏi "thêm khách thì bếp vất vả thêm bao nhiêu", không phải "nấu một món mất mấy phút".
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  A["Big-O: tốc độ tăng theo n"] --> B["Nối tiếp: cộng"]
  A --> C["Lồng nhau: nhân"]
  A --> D["Chia đôi: O(log n)"]
  E{"Chọn sort O(n²) nào?"} -->|"Mặc định"| F["Insertion: stable, gần O(n)"]
  E -->|"Ghi rất đắt"| G["Selection: tối đa n-1 swap"]
  E -->|"Gần như không"| H["Bubble"]
```

::::sheet
### Big-O đo cái gì
Độ phức tạp đếm **số bước** khi đầu vào `n` lớn lên, không đo giây. **Big-O** là cận trên: bỏ hằng số, chỉ giữ số hạng tăng nhanh nhất.

- `3n + 5` thành O(n)
- `n² + 100n + 7` thành O(n²)
- Space thường tính **auxiliary space** (bộ nhớ phụ)
- Merge sort cần O(n) phụ, insertion sort O(1)

### Đọc Big-O từ code
Khối nối tiếp thì **cộng**, khối lồng nhau thì **nhân**, vòng chạy số lần cố định là hằng số, mỗi bước chia đôi là O(log n).

| Dạng code | Kết quả |
| --- | --- |
| Hai vòng lồng, mỗi vòng `n` | O(n²) |
| Vòng trong luôn 20 lần | O(n) |
| Mỗi bước bỏ một nửa | O(log n) |

### Phép thử nhân đôi
Hỏi "`n` gấp đôi thì chi phí tăng bao nhiêu". Java làm khoảng **10⁸ phép** đơn giản mỗi giây: O(n²) với `n = 10⁶` mất cỡ 3 tiếng.

| Big-O | Khi `n` gấp đôi |
| --- | --- |
| O(log n) | thêm một bước |
| O(n) | gấp đôi |
| O(n²) | gấp bốn |

### Ba cách sắp xếp O(n²)
Cả ba đều O(n²), khác nhau ở trường hợp tốt nhất, **stable** (khoá bằng nhau giữ thứ tự) và số lần swap.

```mermaid
flowchart TD
  I["Insertion: chèn vào đoạn đã sắp"] --> I2["Stable, tốt nhất O(n)"]
  B["Bubble: đổi cặp kề nhau"] --> B2["Stable, swap nhiều nhất"]
  S["Selection: chọn nhỏ nhất"] --> S2["Không stable, tối đa n-1 swap"]
```

### Chọn thuật toán nào
Cần chọn thì chọn **insertion sort**: gần O(n) với dữ liệu gần sắp xếp, nên JDK dùng nó cho đoạn ngắn vài chục phần tử.

- Insertion: mặc định, online, mảng nhỏ
- Selection: chỉ khi thao tác ghi rất đắt
- Bubble: gần như không bao giờ
- Thực tế: dùng `Arrays.sort`

### Ghi nhớ
- O(n log n) ổn với `n = 10⁶`; O(n²) tới khoảng `10⁴`.
- Cơ số log không quan trọng trong Big-O.
- `1 + 2 + ... + n = n(n+1)/2`, vẫn là O(n²).
- `ArrayList.add` là O(1) amortized dù có resize.
### Điểm phỏng vấn
- Vì sao bỏ hằng số? → Chỉ quan tâm tốc độ tăng khi `n` lớn.
- Vì sao selection sort không stable? → Swap đường dài nhảy qua phần tử bằng nó.
- Vì sao thư viện vẫn dùng insertion sort? → Đoạn ngắn ít overhead, gần O(n).
### Lỗi thường gặp
- Selection sort so với `a[i]` thay vì `a[min]`: `[3, 1, 2]` sắp sai.
- Đo bằng giây trên một máy rồi kết luận độ phức tạp.
- Hỏi "space complexity" mà không nói có tính input hay không.
::::

## 1. Độ phức tạp của thuật toán

**Ý chính:** đếm số bước chứ không đo giây, vì giây phụ thuộc máy, JIT, dữ liệu; Big-O viết gọn tốc độ tăng của số bước.

### 1.1. Khái niệm

**Time complexity** đếm phép tính cơ bản (vòng lặp, so sánh, gán); **space complexity** đếm bộ nhớ cấp phát thêm. Định nghĩa space "không tính input và output" thật ra là **auxiliary space**: merge sort cần O(n), insertion sort chỉ O(1).

### 1.2. Ký hiệu Big-O

`O(f(n))`: với `n` đủ lớn, chi phí không vượt `c · f(n)`. **Bỏ hằng số** (`3n + 5` thành `O(n)`, `n²/2` thành `O(n²)`) và **giữ số hạng lớn nhất** (`n² + 100n + 7` thành `O(n²)`).

::::deep[Ω, Θ, best/average/worst case và amortized]
Hai ký hiệu hay bị hỏi kèm: **Ω (Omega)** là cận dưới, **Θ (Theta)** là cận chặt (vừa trên vừa dưới). Ngoài đời mọi người nói "Big-O" nhưng ý là Θ của trường hợp xấu nhất.

- **Best / average / worst case**: chi phí của một lần chạy với các loại đầu vào. Insertion sort tốt nhất O(n) khi mảng đã sắp xếp, xấu nhất O(n²) khi mảng ngược.
- **Amortized** (khấu hao): chi phí trung bình qua một chuỗi thao tác. `ArrayList.add` là O(1) amortized dù thỉnh thoảng phải resize.
- Khi bị hỏi "space complexity", nên hỏi lại hoặc nói rõ mình tính auxiliary space.
::::

### 1.3. Ví dụ xác định Big-O

Mỗi phép gán là O(1); rồi cộng, nhân, bỏ hằng số.

| Dạng code | Tính | Kết quả |
| --- | --- | --- |
| 1. Một vòng `n` lần | `T(n) = c·n` | O(n) |
| 2. Hai vòng lồng, mỗi vòng `n` lần | `c·n·n` | O(n²) |
| 3. Vòng trong chạy `i` lần, `i = 1..n` | `c·n(n+1)/2` | O(n²) |
| 4. Vòng trong luôn chạy 20 lần | `20·c·n` | O(n) |
| 5. Vòng 10 lần, nối tiếp vòng `20·n` lần | `10c + 20cn` | O(n) |
| 6. Mỗi bước bỏ một nửa | `n / 2^k = 1` nên `k = log₂ n` | O(log n) |

Nhớ `1 + 2 + ... + n = n(n+1)/2`. Cơ số log không quan trọng: `log₂ n = log₁₀ n / log₁₀ 2`, chỉ khác hằng số.

::::deep[Code của 6 ví dụ và hai cách minh hoạ O(log n)]

**Ví dụ 1: một vòng lặp.** Mỗi phép gán tốn hằng số `c`, tức O(1). Lặp `n` lần ra O(n).

```java
int k = 0;
for (int i = 0; i < n; i++) {
    k = k + 5;          // O(1)
}
```

**Ví dụ 2: hai vòng lồng nhau, mỗi vòng n lần.**

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < n; j++)
        k = k + i + j;
```

**Ví dụ 3: vòng trong phụ thuộc vòng ngoài.** Tổng `c(1 + 2 + ... + n) = (c/2)n² + (c/2)n`, ra O(n²).

```java
for (int i = 1; i <= n; i++)
    for (int j = 1; j <= i; j++)
        k = k + i + j;
```

**Ví dụ 4: vòng trong có số lần cố định.** Hằng số 20 bị bỏ.

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Ví dụ 5: hai vòng nối tiếp.**

```java
for (int j = 0; j < 10; j++) k = k + 4;
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Ví dụ 6: O(log n).** Có hai ví dụ kinh điển:

- *Cách 1:* tìm kiếm nhị phân. Mỗi bước loại một nửa mảng, sau `k` bước còn `n / 2^k` phần tử; dừng khi còn 1, tức `k = log₂ n`.
- *Cách 2:* tính `aⁿ` với `n = 2^k` bằng cách bình phương liên tiếp: `a² = a·a`, `a⁴ = a²·a²`, ... Chỉ cần `k = log₂ n` phép nhân thay vì `n - 1`.

```java
// a^n với n = 2^k: bình phương k lần
static long powerOfTwoExponent(long a, int k) {
    long result = a;
    for (int i = 0; i < k; i++) result = result * result;
    return result;   // powerOfTwoExponent(3, 3) = 3^8 = 6561
}
```

Bài tập 1 ở [phần 2 về đệ quy](/posts/de-quy-va-tim-kiem-nhi-phan) có cách tính `xⁿ` cho `n` bất kỳ.

O(1) gọi là **hằng số**: thời gian không phụ thuộc kích thước đầu vào.
::::

### 1.4. So sánh các mức độ phức tạp

O(n log n) chấp nhận được với `n = 10⁶`; O(n²) chỉ ổn tới khoảng `n = 10⁴`.

| Big-O | Tên | n = 10³ | n = 10⁶ |
| --- | --- | --- | --- |
| O(1) | hằng số | 1 | 1 |
| O(log n) | logarit | ~10 | ~20 |
| O(n) | tuyến tính | 10³ | 10⁶ |
| O(n log n) | tuyến tính-logarit | ~10⁴ | ~2·10⁷ |
| O(n²) | bình phương | 10⁶ | 10¹² |
| O(n³) | bậc ba | 10⁹ (vài giây) | 10¹⁸, không khả thi |
| O(2ⁿ) | hàm mũ | không khả thi | không khả thi |
| O(n!) | giai thừa | không khả thi | không khả thi |

:::til[Java làm được khoảng 10⁸ phép tính đơn giản mỗi giây]{level=junior}
`n = 10⁶`: O(n²) là 10¹² phép, khoảng 3 tiếng; O(n log n) chỉ cỡ 0,2 giây. Ước lượng vậy loại ngay một hướng giải khi phỏng vấn.
:::

**Phép thử nhân đôi:** `n` gấp đôi thì O(log n) thêm **một bước**, O(n) gấp đôi, O(n²) gấp **bốn**, O(2ⁿ) **bình phương**. Đo thật mà thời gian tăng khoảng 4 lần thì gần như chắc có vòng lồng O(n²).

::::deep[Bảng phép thử nhân đôi và nhóm O(n³), O(2ⁿ), O(n!)]
| Big-O | Khi `n` gấp đôi, chi phí... | Ví dụ với `n` từ 1 000 lên 2 000 |
| --- | --- | --- |
| O(1) | không đổi | 1 → 1 |
| O(log n) | tăng thêm **một bước** | ~10 → ~11 |
| O(n) | gấp đôi | 1 000 → 2 000 |
| O(n log n) | hơi hơn gấp đôi | ~10 000 → ~22 000 |
| O(n²) | gấp **bốn** | 10⁶ → 4·10⁶ |
| O(2ⁿ) | **bình phương** (2²ⁿ = (2ⁿ)²) | không khả thi ngay từ đầu |

Ví dụ từng mức:

- O(1): truy cập `a[i]`, `HashMap.get` trung bình.
- O(log n): tìm kiếm nhị phân, thao tác trên `TreeMap`.
- O(n): duyệt mảng, tìm kiếm tuyến tính.
- O(n log n): merge sort, `Arrays.sort`.
- O(n²): bubble/insertion/selection sort.
- O(n³): ba vòng lặp lồng nhau, nhân hai ma trận n×n theo cách thông thường, Floyd–Warshall.
- O(2ⁿ): Fibonacci đệ quy thuần, duyệt mọi tập con.
- O(n!): duyệt mọi hoán vị.

Phép thử nhân đôi hỏi: dữ liệu gấp đôi thì chi phí tăng bao nhiêu? Đo thật: chạy với `n` và `2n`.

- Ở `n = 10³`, O(n³) còn chạy được trong vài giây, nhưng `n` lên 10⁴ là thành 10¹², vài tiếng.
- O(2ⁿ) thường gặp ở thuật toán quay lui (backtracking) không cắt nhánh; O(n!) ở bài sinh mọi hoán vị. Cả hai chỉ chạy nổi với `n` rất nhỏ: cỡ 20–25 cho 2ⁿ, cỡ 10–12 cho n!.
::::

## 2. Các thuật toán sắp xếp cơ bản

**Ý chính:** cả ba đều O(n²), khác nhau ở trường hợp tốt nhất, tính stable và số lần swap; học để có chiến lược giải bài, không phải để thay `Arrays.sort`.

**Stable**: phần tử khoá bằng nhau giữ thứ tự ban đầu. **In-place**: chỉ cần O(1) bộ nhớ phụ.

::::deep[Vì sao phải học sắp xếp khi đã có `Arrays.sort`]
Có ba lý do:

1. Các thuật toán sắp xếp thể hiện nhiều **chiến lược giải bài** (tăng dần, chia để trị, chọn phần tử tốt nhất...) áp dụng được cho bài khác.
2. Bài tập tốt để luyện **kỹ năng lập trình cơ bản**: vòng lặp, điều kiện, mảng, method.
3. Ví dụ rõ nhất để **so sánh hiệu năng** giữa các thuật toán.

Lý do thứ tư cho người làm backend: hiểu **stable** và **in-place** giúp biết khi nào `sort` của thư viện cho kết quả đúng ý (xem [phần 3](/posts/thuat-toan-co-ban-phan-2)).
::::

### 2.1. Insertion sort (sắp xếp chèn)

Giữ đoạn đầu mảng luôn đã sắp xếp, mỗi bước chèn phần tử kế tiếp vào đúng chỗ, như xếp bài khi bốc từng lá.

```java
static void insertionSort(int[] a) {
    for (int i = 1; i < a.length; i++) {
        int current = a[i];
        int k = i - 1;
        while (k >= 0 && a[k] > current) {   // dùng > (không phải >=) để giữ stable
            a[k + 1] = a[k];
            k--;
        }
        a[k + 1] = current;
    }
}
```

Xấu nhất / trung bình **O(n²)**, tốt nhất **O(n)** khi gần sắp xếp. Stable, in-place, **online** (sắp được khi dữ liệu đến từng phần tử). JDK chuyển sang insertion sort cho đoạn ngắn vài chục phần tử.

::::deep[Các bước insertion sort và ví dụ chạy tay `[5, 2, 4, 1]`]
1. Với `i` từ 1 đến `n-1`, đặt `current = a[i]`. Lúc này `a[0..i-1]` đã sắp xếp.
2. Đi lùi `k` từ `i-1` về 0: nếu `a[k] > current` thì dời `a[k]` sang phải một ô (`a[k+1] = a[k]`).
3. Gặp `a[k] <= current` (hoặc hết mảng) thì dừng và đặt `a[k+1] = current`.

| i | current | Mảng sau bước |
| --- | --- | --- |
| 1 | 2 | `[2, 5, 4, 1]` |
| 2 | 4 | `[2, 4, 5, 1]` |
| 3 | 1 | `[1, 2, 4, 5]` |

- Tốt nhất O(n) vì vòng `while` gần như không chạy. Rất nhanh với mảng nhỏ vì ít overhead.
::::

### 2.2. Bubble sort (sắp xếp nổi bọt)

So từng cặp **kề nhau**, đổi chỗ nếu bên trái lớn hơn; sau mỗi lượt phần tử lớn nhất còn lại "nổi" về cuối.

```java
static void bubbleSort(int[] a) {
    for (int end = a.length - 1; end > 0; end--) {
        boolean swapped = false;
        for (int j = 0; j < end; j++) {
            if (a[j] > a[j + 1]) {
                int tmp = a[j]; a[j] = a[j + 1]; a[j + 1] = tmp;
                swapped = true;
            }
        }
        if (!swapped) return;   // một lượt không đổi chỗ nào -> đã sắp xếp
    }
}
```

**O(n²)**, nhờ cờ `swapped` tốt nhất **O(n)**; stable, in-place. Swap nhiều nhất trong ba, gần như không dùng thực tế.

::::deep[Đánh chỉ số cho bubble sort cho đúng]
Hay gặp cách mô tả chỉ số hơi lẫn ("tại lần lặp k = 0..n, tìm được phần tử lớn thứ n và đẩy xuống vị trí n - i"). Chính xác là: sau lượt thứ `k` (đếm từ 0), phần tử lớn thứ `k+1` đã nằm đúng ở vị trí `n-1-k`, nên lượt sau chỉ cần đi tới `n-2-k`.
::::

### 2.3. Selection sort (sắp xếp chọn)

Tìm phần tử nhỏ nhất đưa về đầu, tìm nhỏ nhất trong phần còn lại đưa về vị trí thứ hai, cứ thế.

```java
static void selectionSort(int[] a) {
    for (int i = 0; i < a.length - 1; i++) {
        int min = i;
        for (int j = i + 1; j < a.length; j++)
            if (a[j] < a[min]) min = j;
        if (min != i) {
            int tmp = a[i]; a[i] = a[min]; a[min] = tmp;
        }
    }
}
```

**Luôn O(n²)** so sánh; in-place nhưng **không stable** (`[2a, 2b, 1]`: swap `2a` với `1` cho `[1, 2b, 2a]`). Điểm mạnh duy nhất: tối đa **n - 1 lần swap**.

:::pitfall[Selection sort phải so với `a[min]`, không phải `a[i]`]{level=junior}
`if (a[j] < a[i]) min = j;` cho `min` là vị trí **cuối cùng** nhỏ hơn `a[i]`: `[3, 1, 2]` ra `[2, 1, 3]`, **chưa được sắp xếp**. Code ở trên đã đúng (`a[j] < a[min]`).
:::

::::deep[Thêm về selection sort]
- Swap đường dài có thể nhảy một phần tử qua phần tử bằng nó. Ít swap có ích khi thao tác ghi rất đắt.
- Phản ví dụ chi tiết: với `i = 0`, cả 1 và 2 đều nhỏ hơn 3 nên `min` dừng ở index 2; swap cho `[2, 1, 3]`; với `i = 1` không còn gì nhỏ hơn 1.
- Gặp code viết `a[i]` thì sửa dòng này. Cách bắt lỗi: test mảng nhỏ có nhiều phần tử nhỏ hơn phần tử đầu, so kết quả với `Arrays.sort`.
::::

### 2.4. So sánh ba thuật toán

**Ý chính:** cần chọn thì chọn insertion sort; selection sort chỉ khi ghi rất đắt; bubble sort gần như không bao giờ.

:::tradeoff[Insertion vs bubble vs selection sort]{level=junior}
| | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ phụ | Stable | Số swap |
| --- | --- | --- | --- | --- | --- | --- |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Có | O(n²) lần dời |
| Bubble (có cờ) | O(n) | O(n²) | O(n²) | O(1) | Có | O(n²) |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | Không | O(n) |

Insertion: overhead rất thấp với mảng nhỏ. Selection: swap tối đa n - 1 lần. Bubble: swap nhiều nhất.
:::

## Xem minh hoạ trực quan

**Ý chính:** chạy animation từng bước với vài mảng tự chọn là cách nhanh nhất để nhớ ba thuật toán.

Animation từ sách của Y. Daniel Liang:

- Insertion sort: <https://liveexample.pearsoncmg.com/dsanimation/InsertionSortNeweBook.html>
- Bubble sort: <https://liveexample.pearsoncmg.com/dsanimation/BubbleSortNeweBook.html>
- Selection sort: <http://liveexample.pearsoncmg.com/dsanimation/SelectionSortNeweBook.html>

## Bài tập

### Bài 1: In mảng theo thứ tự lớn nhất, nhỏ nhất, lớn nhì, nhỏ nhì...

Đề: cho mảng `n` số nguyên phân biệt (`1 ≤ n ≤ 1000`), in ra theo thứ tự: lớn nhất, nhỏ nhất, lớn thứ hai, nhỏ thứ hai, ... Ví dụ `{9, 7, 12, 8, 6, 5}` cho ra `12 5 9 6 8 7`.

::::deep[Lời giải Bài 1: sắp xếp rồi hai con trỏ]
Sắp xếp tăng dần, rồi dùng hai con trỏ: `hi` đi từ cuối, `lo` đi từ đầu, lấy xen kẽ.

```java
static int[] maxMinOrder(int[] input) {
    int[] a = input.clone();          // không sửa mảng của người gọi
    Arrays.sort(a);
    int[] out = new int[a.length];
    int lo = 0, hi = a.length - 1, k = 0;
    while (lo <= hi) {
        out[k++] = a[hi--];
        if (lo <= hi) out[k++] = a[lo++];   // n lẻ: phần tử giữa chỉ được lấy một lần
    }
    return out;
}

public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    int n = in.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = in.nextInt();
    StringJoiner sj = new StringJoiner(" ");
    for (int v : maxMinOrder(a)) sj.add(String.valueOf(v));
    System.out.println(sj);
}
```

O(n log n) do bước sort, hai con trỏ chỉ O(n). Với `n ≤ 1000` thì tự viết insertion sort cũng chạy kịp (khoảng 10⁶ phép), một chỗ hợp lý để dùng lại mục 2.
::::

## Ghi nhớ

- [ ] Đọc Big-O của code có vòng lồng, vòng nối tiếp, vòng chia đôi.
- [ ] Thời gian đổi thế nào khi `n` gấp đôi; dùng 10⁸ phép/giây để ước lượng.
- [ ] Worst case, average case và amortized (ví dụ `ArrayList.add`).
- [ ] Vì sao selection sort không stable, vì sao insertion sort vẫn có trong JDK.
- [ ] Lỗi `a[i]` thay vì `a[min]` với phản ví dụ `[3, 1, 2]`.
- [ ] Nói rõ mình tính auxiliary space khi bị hỏi space complexity.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| time complexity | /taɪm kəmˈplɛksəti/ | độ phức tạp thời gian | "The time complexity is O(n log n) because of the sort." |
| auxiliary space | /ɔːɡˈzɪliəri speɪs/ | bộ nhớ phụ | "It runs in O(1) auxiliary space, ignoring the input." |
| upper bound | /ˈʌpər baʊnd/ | cận trên | "Big-O gives an upper bound on the growth rate." |
| worst case / best case | /wɜːrst keɪs/ | trường hợp xấu nhất / tốt nhất | "In the worst case, insertion sort is quadratic." |
| quadratic | /kwɑːˈdrætɪk/ | bình phương | "Two nested loops over the input give quadratic time." |
| logarithmic | /ˌlɔːɡəˈrɪðmɪk/ | logarit | "Binary search is logarithmic because it halves the range each step." |
| stable sort | /ˈsteɪbəl sɔːrt/ | sắp xếp ổn định | "A stable sort keeps equal elements in their original order." |
| in-place | /ɪn pleɪs/ | tại chỗ | "Selection sort is in-place but not stable." |

- "If the input **doubles**, a quadratic algorithm takes **four times** as long, so this won't scale."
- "Insertion sort is my pick among the three: it's **stable**, **in-place**, and nearly linear on almost-sorted data."
- "Amortized cost is **averaged over a sequence of operations**, not over random inputs."
- "Selection sort **isn't stable** because the long-distance swap can jump an element over an equal one."
