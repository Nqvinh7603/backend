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

> Cụm bài **Thuật toán cơ bản**: **1. Big-O và sắp xếp O(n²)** · [2. Đệ quy và tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan) · [3. Merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2)

Hai đoạn code cùng cho ra kết quả đúng vẫn có thể khác nhau rất xa: một đoạn xử lý một triệu bản ghi trong vài mili giây, đoạn kia mất cả tiếng. Thuật toán là phần quyết định chuyện đó. Đây là phần 1 của cụm bài thuật toán, gồm hai việc nền tảng:

1. Đo độ phức tạp bằng **Big-O** và đọc được Big-O từ code.
2. Ba thuật toán sắp xếp cơ bản: **insertion, bubble, selection**, cùng hai khái niệm stable và in-place.

Không cần đọc gì trước. [Phần 2](/posts/de-quy-va-tim-kiem-nhi-phan) là đệ quy, tìm kiếm nhị phân và vài bài kinh điển; [phần 3](/posts/thuat-toan-co-ban-phan-2) là merge sort, quick sort và cách Java thực sự sắp xếp. Các cấu trúc dữ liệu dùng trong cụm bài nằm ở [Cấu trúc dữ liệu](/posts/cau-truc-du-lieu).

## 1. Độ phức tạp của thuật toán

### 1.1. Khái niệm

Độ phức tạp mô tả **chi phí** để chạy thuật toán thay đổi ra sao khi **kích thước đầu vào** `n` tăng lên. Mình không đo bằng giây (vì phụ thuộc máy, JIT, dữ liệu), mà đếm số bước cơ bản theo `n`.

Có hai loại:

- **Độ phức tạp thời gian (time complexity):** số phép tính cơ bản cần thực hiện, đếm qua số vòng lặp, số lần so sánh, số lần gán...
- **Độ phức tạp không gian (space complexity):** lượng bộ nhớ thuật toán cấp phát thêm. Một bản slide ghi rõ "không tính input và output". Cách đếm đó gọi chính xác là **auxiliary space** (bộ nhớ phụ). Khi người phỏng vấn hỏi "space complexity", nên hỏi lại hoặc nói rõ mình đang tính auxiliary space. Ví dụ merge sort cần O(n) bộ nhớ phụ, còn insertion sort chỉ cần O(1).

### 1.2. Ký hiệu Big-O

`O(f(n))` là **cận trên** của tốc độ tăng: với `n` đủ lớn, chi phí không vượt quá `c · f(n)` với một hằng số `c` nào đó. Hai quy tắc khi tính:

1. **Bỏ hằng số:** `3n + 5` thành `O(n)`; `n²/2` thành `O(n²)`.
2. **Chỉ giữ số hạng tăng nhanh nhất:** `n² + 100n + 7` thành `O(n²)`.

Hai ký hiệu đi kèm hay bị hỏi: **Ω (Omega)** là cận dưới, **Θ (Theta)** là cận chặt (vừa là trên vừa là dưới). Trong thực tế mọi người hay nói "Big-O" nhưng ý là Θ của trường hợp xấu nhất.

Cũng cần phân biệt **best / average / worst case**. Ví dụ insertion sort: tốt nhất O(n) khi mảng đã sắp xếp, xấu nhất O(n²) khi mảng ngược. Còn **amortized** (khấu hao) là chi phí trung bình qua một chuỗi thao tác, như `ArrayList.add` là O(1) amortized dù thỉnh thoảng phải resize.

### 1.3. Ví dụ xác định Big-O

Code ví dụ dưới đây là của mình, minh hoạ đúng các trường hợp trong slide.

**Ví dụ 1: một vòng lặp.** Mỗi phép gán tốn hằng số `c` thời gian, tức O(1). Lặp `n` lần thì `T(n) = c·n`, ra **O(n)**.

```java
int k = 0;
for (int i = 0; i < n; i++) {
    k = k + 5;          // O(1)
}
```

O(1) gọi là **hằng số**: thời gian không phụ thuộc kích thước đầu vào.

**Ví dụ 2: hai vòng lồng nhau, mỗi vòng n lần.** `T(n) = c·n·n`, ra **O(n²)**.

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < n; j++)
        k = k + i + j;
```

**Ví dụ 3: vòng trong phụ thuộc vòng ngoài.** Với `i = 1..n`, vòng trong chạy `i` lần. Tổng `c(1 + 2 + ... + n) = c·n(n+1)/2 = (c/2)n² + (c/2)n`, ra **O(n²)**. Công thức cần nhớ: `1 + 2 + ... + n = n(n+1)/2`.

```java
for (int i = 1; i <= n; i++)
    for (int j = 1; j <= i; j++)
        k = k + i + j;
```

**Ví dụ 4: vòng trong có số lần cố định.** Vòng trong luôn chạy 20 lần, nên `T(n) = 20·c·n`, ra **O(n)**. Hằng số 20 bị bỏ.

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Ví dụ 5: hai vòng nối tiếp.** Vòng đầu 10 lần, vòng sau `20·n` lần. `T(n) = 10c + 20cn`, ra **O(n)**. Các khối chạy **nối tiếp** thì **cộng**, khối **lồng nhau** thì **nhân**.

```java
for (int j = 0; j < 10; j++) k = k + 4;
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Ví dụ 6: O(log n).** Hai bản slide dùng hai ví dụ khác nhau, mình ghi cả hai:

- *Bản 1:* tìm kiếm nhị phân. Mỗi bước loại một nửa mảng, nên sau `k` bước còn `n / 2^k` phần tử; dừng khi còn 1, tức `k = log₂ n`.
- *Bản 2:* tính `aⁿ` với `n` là lũy thừa của 2 (`n = 2^k`) bằng cách bình phương liên tiếp: `a² = a·a`, `a⁴ = a²·a²`, ... Chỉ cần `k = log₂ n` phép nhân thay vì `n - 1`.

```java
// a^n với n = 2^k: bình phương k lần
static long powerOfTwoExponent(long a, int k) {
    long result = a;
    for (int i = 0; i < k; i++) result = result * result;
    return result;   // powerOfTwoExponent(3, 3) = 3^8 = 6561
}
```

Cơ số của log không quan trọng trong Big-O vì `log₂ n = log₁₀ n / log₁₀ 2`, khác nhau một hằng số. Bài tập 1 ở [phần 2 về đệ quy](/posts/de-quy-va-tim-kiem-nhi-phan) có cách tính `xⁿ` cho `n` bất kỳ.

### 1.4. So sánh các mức độ phức tạp

| Big-O | Tên | n = 10³ | n = 10⁶ | Ví dụ |
| --- | --- | --- | --- | --- |
| O(1) | hằng số | 1 | 1 | truy cập `a[i]`, `HashMap.get` trung bình |
| O(log n) | logarit | ~10 | ~20 | tìm kiếm nhị phân, thao tác trên `TreeMap` |
| O(n) | tuyến tính | 10³ | 10⁶ | duyệt mảng, tìm kiếm tuyến tính |
| O(n log n) | tuyến tính-logarit | ~10⁴ | ~2·10⁷ | merge sort, `Arrays.sort` |
| O(n²) | bình phương | 10⁶ | 10¹² | bubble/insertion/selection sort |
| O(n³) | bậc ba | 10⁹ (vài giây) | 10¹⁸, không khả thi | ba vòng lặp lồng nhau, nhân hai ma trận n×n kiểu ngây thơ, Floyd–Warshall |
| O(2ⁿ) | hàm mũ | không khả thi | không khả thi | Fibonacci đệ quy ngây thơ, duyệt mọi tập con |
| O(n!) | giai thừa | không khả thi | không khả thi | duyệt mọi hoán vị |

:::til[Java làm được khoảng 10⁸ phép tính đơn giản mỗi giây]{level=junior}
Một con số ước lượng hữu ích: Java làm được khoảng **10⁸ phép tính đơn giản mỗi giây**. Với `n = 10⁶`, O(n²) là 10¹² phép, khoảng 3 tiếng; O(n log n) chỉ cỡ 0,2 giây. Ước lượng nhanh như vậy giúp loại ngay một hướng giải khi phỏng vấn.
:::

Biểu đồ trong slide có thêm đường O(n³) (ghi nhầm là "O(x³)", "O(x²)", dùng `x` thay cho `n`). Ở `n = 10³`, O(n³) còn chạy được trong vài giây, nhưng `n` chỉ cần lên 10⁴ là thành 10¹², vài tiếng.

**Phép thử nhân đôi.** Cách nhanh nhất để cảm nhận Big-O là hỏi: *nếu dữ liệu tăng gấp đôi thì chi phí tăng bao nhiêu?*

| Big-O | Khi `n` gấp đôi, chi phí... | Ví dụ với `n` từ 1 000 lên 2 000 |
| --- | --- | --- |
| O(1) | không đổi | 1 → 1 |
| O(log n) | tăng thêm **một bước** | ~10 → ~11 |
| O(n) | gấp đôi | 1 000 → 2 000 |
| O(n log n) | hơi hơn gấp đôi | ~10 000 → ~22 000 |
| O(n²) | gấp **bốn** | 10⁶ → 4·10⁶ |
| O(2ⁿ) | **bình phương** (2²ⁿ = (2ⁿ)²) | không khả thi ngay từ đầu |

Phép thử này dùng được cả khi đo thực tế: chạy với `n` và `2n`, nếu thời gian tăng khoảng 4 lần thì gần như chắc chắn có một vòng lặp lồng O(n²) đâu đó. Nhóm O(2ⁿ) thường gặp ở thuật toán quay lui (backtracking) không cắt nhánh, nhóm O(n!) ở bài sinh mọi hoán vị; cả hai chỉ chạy nổi với `n` rất nhỏ (cỡ 20–25 cho 2ⁿ, cỡ 10–12 cho n!).

## 2. Các thuật toán sắp xếp cơ bản

Tại sao phải học sắp xếp khi đã có `Arrays.sort`? Slide đưa ra ba lý do và mình đồng ý:

1. Các thuật toán sắp xếp thể hiện nhiều **chiến lược giải bài** khác nhau (tăng dần, chia để trị, chọn phần tử tốt nhất...) mà mình áp dụng được cho bài khác.
2. Đây là bài tập tốt để luyện **kỹ năng lập trình cơ bản**: vòng lặp, điều kiện, mảng, method.
3. Đây là ví dụ rõ ràng nhất để **so sánh hiệu năng** giữa các thuật toán.

Thêm lý do thứ tư cho người làm backend: hiểu **stable** và **in-place** giúp mình biết khi nào `sort` của thư viện cho kết quả đúng ý (xem [phần 3](/posts/thuat-toan-co-ban-phan-2)).

Hai khái niệm cần biết trước:

- **Stable (ổn định):** hai phần tử có khoá bằng nhau giữ nguyên thứ tự tương đối như ban đầu.
- **In-place (tại chỗ):** chỉ cần O(1) bộ nhớ phụ.

### 2.1. Insertion sort (sắp xếp chèn)

**Ý tưởng:** giữ một đoạn đầu mảng **luôn đã sắp xếp**. Mỗi bước lấy phần tử kế tiếp và chèn nó vào đúng chỗ trong đoạn đó, giống cách xếp bài khi bốc từng lá. Khi chèn xong phần tử cuối cùng, cả mảng đã được sắp xếp.

**Các bước:**

1. Với `i` từ 1 đến `n-1`, đặt `current = a[i]`. Lúc này `a[0..i-1]` đã sắp xếp.
2. Đi lùi `k` từ `i-1` về 0: nếu `a[k] > current` thì dời `a[k]` sang phải một ô (`a[k+1] = a[k]`).
3. Gặp `a[k] <= current` (hoặc hết mảng) thì dừng và đặt `a[k+1] = current`.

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

Ví dụ với `[5, 2, 4, 1]`:

| i | current | Mảng sau bước |
| --- | --- | --- |
| 1 | 2 | `[2, 5, 4, 1]` |
| 2 | 4 | `[2, 4, 5, 1]` |
| 3 | 1 | `[1, 2, 4, 5]` |

- Độ phức tạp: xấu nhất / trung bình **O(n²)**, tốt nhất **O(n)** khi mảng gần như đã sắp xếp (vòng `while` gần như không chạy).
- Stable, in-place, **online** (sắp xếp được khi dữ liệu đến từng phần tử).
- Rất nhanh với mảng nhỏ vì ít overhead. Đây là lý do thuật toán sắp xếp của JDK chuyển sang insertion sort cho các đoạn ngắn vài chục phần tử.

### 2.2. Bubble sort (sắp xếp nổi bọt)

**Ý tưởng:** đi qua mảng, so sánh từng cặp **kề nhau** và đổi chỗ nếu bên trái lớn hơn bên phải. Sau mỗi lượt, phần tử lớn nhất còn lại "nổi" về cuối đoạn chưa sắp xếp.

> Slide mô tả "tại lần lặp k = 0..n, tìm được phần tử lớn thứ n và đẩy xuống vị trí n - i", phần chỉ số hơi lẫn. Nói cho chính xác: sau lượt thứ `k` (đếm từ 0), phần tử lớn thứ `k+1` đã nằm đúng ở vị trí `n-1-k`, nên lượt sau chỉ cần đi tới `n-2-k`.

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

- Độ phức tạp: **O(n²)**; nhờ cờ `swapped`, tốt nhất **O(n)**.
- Stable, in-place.
- Trong thực tế gần như không dùng: số lần swap nhiều nhất trong ba thuật toán.

### 2.3. Selection sort (sắp xếp chọn)

**Ý tưởng:** tìm phần tử nhỏ nhất, đưa về vị trí đầu tiên; tìm phần tử nhỏ nhất trong phần còn lại, đưa về vị trí thứ hai; cứ thế tiếp tục.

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

- Độ phức tạp: **luôn O(n²)** phép so sánh, kể cả khi mảng đã sắp xếp.
- In-place nhưng **không stable**: phép swap đường dài có thể nhảy một phần tử qua phần tử bằng nó. Ví dụ `[2a, 2b, 1]`: swap `2a` với `1` cho ra `[1, 2b, 2a]`.
- Điểm mạnh duy nhất: tối đa **n - 1 lần swap**. Có ích khi thao tác ghi rất đắt.

:::pitfall[Selection sort phải so với `a[min]`, không phải `a[i]`]{level=junior}
Code selection sort trong slide (dạng ảnh) viết vòng trong là `if (a[j] < a[i]) min = j;`. So với `a[i]` thay vì `a[min]` thì `min` không phải vị trí nhỏ nhất, mà là vị trí **cuối cùng** có giá trị nhỏ hơn `a[i]`. Ví dụ `[3, 1, 2]`: với `i = 0`, cả 1 và 2 đều nhỏ hơn 3 nên `min` dừng ở index 2; swap cho `[2, 1, 3]`; với `i = 1` không còn gì nhỏ hơn 1, kết quả cuối là `[2, 1, 3]`, **chưa được sắp xếp**. Code ở trên đã đúng (`a[j] < a[min]`). Nếu bạn chép từ slide, đây là chỗ cần sửa. Cách bắt lỗi kiểu này: test với mảng nhỏ có nhiều phần tử nhỏ hơn phần tử đầu, và so kết quả với `Arrays.sort`.
:::

### 2.4. So sánh ba thuật toán

:::tradeoff[Insertion vs bubble vs selection sort]{level=junior}
| | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ phụ | Stable | Số swap |
| --- | --- | --- | --- | --- | --- | --- |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Có | O(n²) lần dời |
| Bubble (có cờ) | O(n) | O(n²) | O(n²) | O(1) | Có | O(n²) |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | Không | O(n) |

Nếu phải chọn một trong ba thì chọn **insertion sort**: stable, gần O(n) với dữ liệu gần như đã sắp xếp, và overhead rất thấp với mảng nhỏ. Selection sort chỉ đáng dùng khi thao tác ghi rất đắt, vì nó swap tối đa n - 1 lần. Bubble sort swap nhiều nhất và gần như không bao giờ là lựa chọn đúng.
:::

## Xem minh hoạ trực quan

Animation từng bước (từ sách của Y. Daniel Liang), nên mở ra chạy thử với vài mảng tự chọn:

- Insertion sort: <https://liveexample.pearsoncmg.com/dsanimation/InsertionSortNeweBook.html>
- Bubble sort: <https://liveexample.pearsoncmg.com/dsanimation/BubbleSortNeweBook.html>
- Selection sort: <http://liveexample.pearsoncmg.com/dsanimation/SelectionSortNeweBook.html>

## Bài tập

### Bài 1: In mảng theo thứ tự lớn nhất, nhỏ nhất, lớn nhì, nhỏ nhì...

Đề (diễn đạt lại): cho mảng `n` số nguyên phân biệt (`1 ≤ n ≤ 1000`), in ra theo thứ tự: lớn nhất, nhỏ nhất, lớn thứ hai, nhỏ thứ hai, ... Ví dụ `{9, 7, 12, 8, 6, 5}` cho ra `12 5 9 6 8 7`.

**Lời giải:** sắp xếp tăng dần, rồi dùng hai con trỏ: `hi` đi từ cuối, `lo` đi từ đầu, lấy xen kẽ.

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

## Câu hỏi phỏng vấn

### Junior

:::interview[Big-O là gì? Vì sao bỏ hằng số?]{level=junior}
Big-O mô tả cận trên của tốc độ tăng chi phí khi `n` lớn dần. Hằng số bị bỏ vì nó phụ thuộc máy, ngôn ngữ, compiler, và khi `n` đủ lớn thì dạng của hàm (n so với n²) mới là thứ quyết định. Dù vậy, với `n` nhỏ thì hằng số vẫn có ý nghĩa trong thực tế.
:::

:::interview[Stable sort nghĩa là gì?]{level=junior}
Các phần tử có khoá bằng nhau giữ nguyên thứ tự tương đối như trước khi sắp xếp. Insertion và bubble sort là stable; selection sort thì không.
:::

:::interview[Nếu dữ liệu tăng gấp đôi, thời gian chạy của O(1), O(log n), O(n), O(n²) thay đổi thế nào?]{level=junior}
O(1) không đổi; O(log n) chỉ thêm một bước (vì log₂(2n) = log₂ n + 1); O(n) gấp đôi; O(n log n) hơn gấp đôi một chút; O(n²) gấp bốn; O(2ⁿ) bị bình phương. Đây cũng là cách kiểm tra nhanh bằng benchmark: đo với `n` và `2n`, tỉ lệ thời gian cho biết bậc tăng.
:::

### Mid

:::interview[Một bản selection sort viết `if (a[j] < a[i]) min = j;`. Sai ở đâu, cho phản ví dụ?]{level=mid}
Phải so với `a[min]` (giá trị nhỏ nhất tìm được đến giờ), không phải `a[i]`. So với `a[i]` thì `min` chỉ là vị trí cuối cùng nhỏ hơn `a[i]`. Phản ví dụ `[3, 1, 2]`: lượt đầu `min` = 2, swap ra `[2, 1, 3]`, các lượt sau không đổi gì nên kết quả sai. Bài học: với thuật toán "chọn phần tử tốt nhất", biến tốt nhất phải là thứ được so sánh; và luôn test bằng mảng nhỏ có nhiều phần tử cạnh tranh, đối chiếu với `Arrays.sort`.
:::

:::interview[Vì sao insertion sort vẫn được dùng trong thư viện chuẩn dù là O(n²)?]{level=mid}
Với mảng nhỏ (vài chục phần tử), hằng số rất thấp: không gọi đệ quy, truy cập tuần tự, ít overhead. Với dữ liệu gần như đã sắp xếp nó gần O(n). Vì vậy các thuật toán hỗn hợp như TimSort và dual-pivot quicksort của JDK chuyển sang insertion sort cho các đoạn nhỏ.
:::

:::interview[Best case, average case, worst case và amortized khác nhau thế nào?]{level=mid}
Best/average/worst case mô tả chi phí của **một** lần chạy với các loại đầu vào khác nhau: insertion sort tốt nhất O(n) khi mảng đã sắp xếp, xấu nhất O(n²) khi mảng ngược, trung bình O(n²). Amortized là chi phí trung bình **trên một chuỗi thao tác** trong trường hợp xấu nhất, không dựa vào xác suất: `ArrayList.add` có lần O(n) khi resize, nhưng n lần `add` tốn tổng O(n), nên mỗi lần là O(1) amortized. Average case cần giả định phân phối dữ liệu, amortized thì không.
:::

:::interview[Vì sao selection sort không stable? Khi nào nó vẫn đáng dùng?]{level=mid}
Mỗi bước nó swap phần tử nhỏ nhất với phần tử ở đầu đoạn chưa sắp xếp; phép swap "đường dài" đó có thể đưa một phần tử nhảy qua phần tử khác có cùng khoá. Ví dụ `[2a, 2b, 1]`: swap `2a` với `1` cho `[1, 2b, 2a]`, thứ tự của hai số 2 bị đảo. Điểm mạnh duy nhất là chỉ swap tối đa n - 1 lần, nên có ích khi thao tác ghi rất đắt (ví dụ ghi vào flash memory); còn lại insertion sort tốt hơn.
:::

### Senior

:::interview[Khi nào O(n log n) lại chậm hơn O(n²) trong thực tế?]{level=senior}
Khi `n` nhỏ, hằng số và các yếu tố phần cứng chiếm ưu thế: insertion sort trên 20 phần tử nhanh hơn merge sort vì không cấp phát, không đệ quy, truy cập tuần tự. Big-O chỉ nói về xu hướng khi `n → ∞`. Đó là lý do có các thuật toán lai và lý do phải đo bằng benchmark (JMH) thay vì chỉ suy luận.
:::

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

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, viết lại theo cách hiểu của mình.
