---
title: "Thuật toán cơ bản: Big-O và ba thuật toán sắp xếp O(n²)"
description: "Vì sao code chạy 1 giây trên staging lại mất 3 tiếng trên production: đọc Big-O bằng trực giác, phép thử nhân đôi, ước lượng 10⁸ phép mỗi giây, ba thuật toán sắp xếp O(n²) và cách duyệt độ phức tạp của code AI viết."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [big-o, time-complexity, insertion-sort, bubble-sort, selection-sort, stable-sort]
---

> Cụm bài **Thuật toán cơ bản**: **1. Big-O và sắp xếp O(n²)** · [2. Đệ quy và tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan) · [3. Merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2)

:::summary
```mermaid
flowchart LR
  D["n gấp đôi"] --> L["O(log n): thêm một bước"]
  D --> N["O(n): gấp đôi"]
  D --> Q["O(n²): gấp bốn"]
  Q --> X["10⁶ phần tử: khoảng 3 tiếng"]
```

- Big-O trả lời "dữ liệu tăng thì chi phí tăng nhanh cỡ nào", không trả lời "chạy mất mấy giây".
- Đọc từ code: nối tiếp thì cộng, lồng nhau thì nhân, chia đôi mỗi bước là O(log n).
- Phép thử nhân đôi: `n` gấp đôi mà thời gian gấp bốn thì gần như chắc có vòng lồng O(n²).
- Ước lượng nhanh: Java làm khoảng 10⁸ phép đơn giản mỗi giây; O(n²) với `n = 10⁶` mất cỡ 3 tiếng.
- Ba sort O(n²) chỉ còn để hiểu stable và insertion sort trong JDK; code thật gọi `Arrays.sort` hoặc `List.sort`.

**Đọc tiếp nếu:** bạn sắp duyệt code AI viết có vòng lặp trên dữ liệu lớn, hoặc job chạy ổn trên staging nhưng chậm hẳn trên production.
:::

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

## 1. Vấn đề thật

Job đối soát 10.000 giao dịch với 10.000 dòng sao kê ngân hàng chạy 1 giây trên staging. Production có 1 triệu mỗi bên: gấp 100 lần dữ liệu, nhưng job chạy khoảng **3 tiếng**, gấp 10.000 lần. Code không sai, chỉ có hai vòng lặp lồng nhau.

## 2. Vì sao code chậm theo cấp số

**Ý chính:** chi phí phụ thuộc vào **hình dạng** của vòng lặp, không phụ thuộc ngôn ngữ hay máy; hai vòng lồng trên `n` phần tử là `n × n` bước, dù mỗi bước nhanh cỡ nào.

Big-O giống hỏi "thêm khách thì bếp vất vả thêm bao nhiêu", không phải "nấu một món mất mấy phút". Nó bỏ hằng số, chỉ giữ số hạng tăng nhanh nhất: `3n + 5` là O(n), `n² + 100n + 7` là O(n²). Máy nhanh gấp 10 lần chỉ đẩy giới hạn O(n²) từ `n = 10⁴` lên khoảng `3·10⁴`.

```mermaid
flowchart TD
  C["Code"] --> S{"Hình dạng vòng lặp"}
  S -->|"nối tiếp"| A["cộng: O(n) + O(n) = O(n)"]
  S -->|"lồng nhau"| M["nhân: O(n) × O(n) = O(n²)"]
  S -->|"số lần cố định"| K["hằng số: bỏ"]
  S -->|"mỗi bước bỏ một nửa"| H["O(log n)"]
```

Ngôn ngữ nào cũng vậy: `for` lồng trong Go, `array.includes` trong `map` của JavaScript, nested loop join không index trong database đều là O(n·m).

| Big-O | `n = 10³` | `n = 10⁶` | Ở `10⁸` phép/giây |
| --- | --- | --- | --- |
| O(log n) | ~10 | ~20 | tức thì |
| O(n) | 10³ | 10⁶ | 0,01 giây |
| O(n log n) | ~10⁴ | ~2·10⁷ | 0,2 giây |
| O(n²) | 10⁶ | 10¹² | khoảng 3 tiếng |

## 3. Mô hình tư duy

**Ý chính:** trước khi viết, hỏi "`n` lớn nhất là bao nhiêu" rồi nhân với Big-O; ra quá 10⁸ thì đổi hướng giải trước khi tối ưu từng dòng.

Ba câu hỏi theo thứ tự:

1. `n` thật trên production, và sau một năm, là bao nhiêu?
2. Vòng lặp nào chạy trong vòng lặp nào? Kể cả vòng ẩn: `list.contains`, `indexOf`, `removeAll` đều là một vòng O(n).
3. Câu hỏi bên trong có trả lời nhanh hơn được không: `HashSet`/`HashMap` O(1), hoặc sắp xếp rồi quét O(n log n)?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Ước lượng bằng Big-O | chọn hướng giải, `n` từ 10⁴ trở lên, review code trên dữ liệu lớn | `n` luôn nhỏ (dưới 100): hằng số và cache quyết định |
| Đo bằng phép thử nhân đôi | nghi một job chậm dần theo dữ liệu | chỉ có một lần đo trên một máy |
| Benchmark (JMH) | so hai cách cùng Big-O | chưa loại được hướng O(n²) |
| Tự viết sort O(n²) | đoạn rất ngắn, dữ liệu gần sắp xếp, đến từng phần tử | gần như mọi code backend: gọi `Arrays.sort`, `List.sort` |

## 4. Trong Java

**Ý chính:** cách sửa O(n²) phổ biến nhất là dựng một `HashMap` trước vòng lặp: đổi `n × n` thành `n + n`.

```java
// O(n·m): với mỗi giao dịch, quét lại toàn bộ sao kê
for (Txn t : txns)
    for (BankLine b : lines)
        if (b.ref().equals(t.ref())) match(t, b);

// O(n + m): dựng chỉ mục một lần, mỗi lần tra O(1) trung bình
Map<String, BankLine> byRef = new HashMap<>();
for (BankLine b : lines) byRef.put(b.ref(), b);
for (Txn t : txns) {
    BankLine b = byRef.get(t.ref());
    if (b != null) match(t, b);
}
```

1 triệu mỗi bên: khoảng 10¹² phép so với 2·10⁶. Ngôn ngữ khác: Go dùng `map[string]BankLine`; C# `Dictionary`; Node.js `Map`; SQL thì đặt index cho cột join.

::::deep[Ω, Θ, best/average/worst case và amortized]
Hai ký hiệu hay bị hỏi kèm: **Ω (Omega)** là cận dưới, **Θ (Theta)** là cận chặt (vừa trên vừa dưới). Ngoài đời mọi người nói "Big-O" nhưng ý là Θ của trường hợp xấu nhất. `O(f(n))`: với `n` đủ lớn, chi phí không vượt `c · f(n)`; `n²/2` thành `O(n²)`.

- **Time complexity** đếm phép tính cơ bản (vòng lặp, so sánh, gán); **space complexity** đếm bộ nhớ cấp phát thêm. Đếm số bước chứ không đo giây, vì giây phụ thuộc máy, JIT, dữ liệu.
- Định nghĩa space "không tính input và output" thật ra là **auxiliary space**: merge sort cần O(n), insertion sort chỉ O(1).
- **Best / average / worst case**: chi phí của một lần chạy với các loại đầu vào. Insertion sort tốt nhất O(n) khi mảng đã sắp xếp, xấu nhất O(n²) khi mảng ngược.
- **Amortized** (khấu hao): chi phí trung bình qua một chuỗi thao tác. `ArrayList.add` là O(1) amortized dù thỉnh thoảng phải resize.
- Khi bị hỏi "space complexity", nên hỏi lại hoặc nói rõ mình tính auxiliary space.
::::

::::deep[Sáu ví dụ đọc Big-O từ code]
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

::::deep[Bảng đầy đủ các mức độ phức tạp và phép thử nhân đôi]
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

::::deep[Ba thuật toán sắp xếp O(n²): insertion, bubble, selection]
Cả ba đều O(n²), khác nhau ở trường hợp tốt nhất, tính stable và số lần swap; học để có chiến lược giải bài, không phải để thay `Arrays.sort`. **Stable**: phần tử khoá bằng nhau giữ thứ tự ban đầu. **In-place**: chỉ cần O(1) bộ nhớ phụ.

**Vì sao vẫn học khi đã có `Arrays.sort`:**

1. Các thuật toán sắp xếp thể hiện nhiều **chiến lược giải bài** (tăng dần, chia để trị, chọn phần tử tốt nhất...).
2. Bài tập tốt để luyện **kỹ năng lập trình cơ bản**: vòng lặp, điều kiện, mảng, method.
3. Ví dụ rõ nhất để **so sánh hiệu năng**.
4. Với người làm backend, hiểu **stable** và **in-place** giúp biết khi nào `sort` của thư viện cho kết quả đúng ý (xem [phần 3](/posts/thuat-toan-co-ban-phan-2)).

**Insertion sort (sắp xếp chèn).** Giữ đoạn đầu mảng luôn đã sắp xếp, mỗi bước chèn phần tử kế tiếp vào đúng chỗ, như xếp bài khi bốc từng lá.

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

1. Với `i` từ 1 đến `n-1`, đặt `current = a[i]`. Lúc này `a[0..i-1]` đã sắp xếp.
2. Đi lùi `k` từ `i-1` về 0: nếu `a[k] > current` thì dời `a[k]` sang phải một ô (`a[k+1] = a[k]`).
3. Gặp `a[k] <= current` (hoặc hết mảng) thì dừng và đặt `a[k+1] = current`.

Chạy tay `[5, 2, 4, 1]`:

| i | current | Mảng sau bước |
| --- | --- | --- |
| 1 | 2 | `[2, 5, 4, 1]` |
| 2 | 4 | `[2, 4, 5, 1]` |
| 3 | 1 | `[1, 2, 4, 5]` |

Tốt nhất O(n) vì vòng `while` gần như không chạy. Rất nhanh với mảng nhỏ vì ít overhead.

**Bubble sort (sắp xếp nổi bọt).** So từng cặp **kề nhau**, đổi chỗ nếu bên trái lớn hơn; sau mỗi lượt phần tử lớn nhất còn lại "nổi" về cuối.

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

**O(n²)**, nhờ cờ `swapped` tốt nhất **O(n)**; stable, in-place. Swap nhiều nhất trong ba, gần như không dùng thực tế. Đánh chỉ số cho đúng: hay gặp cách mô tả hơi lẫn ("tại lần lặp k = 0..n, tìm được phần tử lớn thứ n và đẩy xuống vị trí n - i"). Chính xác là: sau lượt thứ `k` (đếm từ 0), phần tử lớn thứ `k+1` đã nằm đúng ở vị trí `n-1-k`, nên lượt sau chỉ cần đi tới `n-2-k`.

**Selection sort (sắp xếp chọn).** Tìm phần tử nhỏ nhất đưa về đầu, tìm nhỏ nhất trong phần còn lại đưa về vị trí thứ hai, cứ thế.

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

**Luôn O(n²)** so sánh; in-place nhưng **không stable** (`[2a, 2b, 1]`: swap `2a` với `1` cho `[1, 2b, 2a]`). Điểm mạnh duy nhất: tối đa **n - 1 lần swap**. Swap đường dài có thể nhảy một phần tử qua phần tử bằng nó; ít swap có ích khi thao tác ghi rất đắt.

:::pitfall[Selection sort phải so với `a[min]`, không phải `a[i]`]{level=junior}
`if (a[j] < a[i]) min = j;` cho `min` là vị trí **cuối cùng** nhỏ hơn `a[i]`: `[3, 1, 2]` ra `[2, 1, 3]`, **chưa được sắp xếp**. Code ở trên đã đúng (`a[j] < a[min]`). Với `i = 0`, cả 1 và 2 đều nhỏ hơn 3 nên `min` dừng ở index 2; swap cho `[2, 1, 3]`; với `i = 1` không còn gì nhỏ hơn 1. Cách bắt lỗi: test mảng nhỏ có nhiều phần tử nhỏ hơn phần tử đầu, so kết quả với `Arrays.sort`.
:::

:::tradeoff[Insertion vs bubble vs selection sort]{level=junior}
| | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ phụ | Stable | Số swap |
| --- | --- | --- | --- | --- | --- | --- |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Có | O(n²) lần dời |
| Bubble (có cờ) | O(n) | O(n²) | O(n²) | O(1) | Có | O(n²) |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | Không | O(n) |

Cần chọn thì chọn insertion sort: overhead rất thấp với mảng nhỏ. Selection sort chỉ khi ghi rất đắt (swap tối đa n - 1 lần). Bubble sort gần như không bao giờ (swap nhiều nhất).
:::

Chạy animation từng bước với vài mảng tự chọn là cách nhanh nhất để nhớ ba thuật toán. Animation từ sách của Y. Daniel Liang:

- Insertion sort: <https://liveexample.pearsoncmg.com/dsanimation/InsertionSortNeweBook.html>
- Bubble sort: <https://liveexample.pearsoncmg.com/dsanimation/BubbleSortNeweBook.html>
- Selection sort: <http://liveexample.pearsoncmg.com/dsanimation/SelectionSortNeweBook.html>
::::

## 5. Làm việc với AI

**Ý chính:** AI viết code đúng trên dữ liệu test nhỏ rất nhanh. Nó ít khi tự hỏi `n` thật là bao nhiêu, nên phần bạn tự kiểm là vòng lặp ẩn và kích thước dữ liệu.

**Giao cho AI:** đổi vòng lồng sang `HashMap`/`HashSet`, sinh dữ liệu test 10⁵–10⁶ phần tử, viết benchmark JMH với `n` và `2n`.

**Tự kiểm trong code AI viết:**

- [ ] Không có `contains`, `indexOf`, `remove(Object)` hay `removeAll` của `List` nằm trong vòng lặp trên cùng dữ liệu.
- [ ] Mỗi vòng lặp lồng có ghi `n` lớn nhất; tích các `n` dưới 10⁸.
- [ ] Không gọi query database hay HTTP trong vòng lặp (N+1): đó cũng là O(n) lần một thao tác đắt.
- [ ] Độ phức tạp AI ghi trong comment khớp với hình dạng vòng lặp bạn đếm được.
- [ ] Có ít nhất một test hoặc benchmark ở cỡ dữ liệu production, không chỉ 5 phần tử.
- [ ] Code sắp xếp gọi `Arrays.sort`/`List.sort`; sort tự viết phải có lý do ghi rõ.

**Prompt mẫu:**

```text
Đây là hàm đối soát (code bên dưới). Production: 1 triệu giao dịch, 1 triệu dòng sao kê.
1. Liệt kê mọi vòng lặp, kể cả vòng ẩn trong method thư viện, và Big-O của cả hàm.
2. Ước lượng thời gian ở 10^8 phép/giây.
3. Đề xuất bản O(n + m), giữ nguyên kết quả khi ref trùng.
4. Viết benchmark chạy n = 100.000 và 200.000 để chứng minh.
Chưa sửa code cho tới khi tôi đồng ý với phân tích ở bước 1.
```

## 6. Bài tập thời AI

**Ý chính:** luyện ba việc: bắt lỗi trong sort AI viết mà test vẫn xanh, chọn hướng giải bằng ước lượng, đọc Big-O từ số liệu thời gian.

### Bài 1: Duyệt selection sort AI viết

Thiết bị nhúng ghi flash rất đắt, nên team cần sort ít lần ghi cho mảng 16 phần tử. AI viết hàm dưới, mô tả "selection sort, stable, đã test với `[5, 4, 3, 2, 1]`". Test đó xanh. Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
static void sortFewWrites(int[] a) {
    for (int i = 0; i < a.length - 1; i++) {
        int min = i;
        for (int j = i + 1; j < a.length; j++)
            if (a[j] < a[i]) min = j;
        if (min != i) { int t = a[i]; a[i] = a[min]; a[min] = t; }
    }
}
```

::::deep[Lời giải Bài 1]
- Lỗi chính: so với `a[i]` thay vì `a[min]`, nên `min` là vị trí **cuối cùng** nhỏ hơn `a[i]`, không phải nhỏ nhất. `[5, 4, 3, 2, 1]` tình cờ ra đúng; `[3, 1, 2]` ra `[2, 1, 3]`.
- Test chứng minh: sinh 1.000 mảng ngẫu nhiên 16 phần tử, so với bản sao đã qua `Arrays.sort`; thêm riêng ca `[3, 1, 2]`.
- Sửa: `if (a[j] < a[min]) min = j;`.
- Lỗi thứ hai nằm ở mô tả: selection sort **không stable** (`[2a, 2b, 1]` thành `[1, 2b, 2a]`). Với `int[]` thì không ai thấy; nếu sau này sort object theo khoá thì kết quả sai thứ tự. Sửa mô tả, hoặc chọn insertion sort nếu cần stable.
::::

### Bài 2: Chọn hướng tìm đơn trùng

Mỗi ngày 2 triệu đơn hàng. Cần tìm cặp đơn cùng khách, cùng số tiền, cách nhau dưới 5 phút. AI đưa hai phương án: **(A)** hai vòng lặp so mọi cặp, có `break` sớm, "trung bình rất nhanh"; **(B)** sắp xếp theo (khách, thời gian) rồi quét các đơn kề nhau. Chọn một, ước lượng thời gian, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
- (A) là O(n²): khoảng `(2·10⁶)² / 2 = 2·10¹²` cặp, ở 10⁸ phép/giây là khoảng 5–6 tiếng. `break` sớm không giúp khi phần lớn cặp không trùng.
- (B) là O(n log n): khoảng `2·10⁶ × 21 ≈ 4·10⁷` phép, dưới 1 giây. Sau sort, đơn trùng nằm kề nhau trong cùng khách; chỉ cần so với các đơn trong cửa sổ 5 phút phía trước.
- Đổi lựa chọn khi: nhóm theo khách bằng `HashMap<customerId, List<Order>>` rồi sort từng nhóm nhỏ, gần O(n); dữ liệu đã nằm trong database thì để SQL làm với index `(customer_id, created_at)` và window function `LAG`.
::::

### Bài 3: Đọc một sự cố

Job xuất báo cáo đêm, dashboard ghi: 100.000 dòng mất 12 giây, 200.000 dòng mất 48 giây, tuần này 400.000 dòng mất 190 giây và job bị timeout ở 180 giây. CPU một core 100%, không lỗi trong log. Profiler: 90% thời gian ở `ArrayList.indexOf`, gọi từ `ReportService.dedupe`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán bằng phép thử nhân đôi: dữ liệu gấp đôi, thời gian gấp bốn (12 → 48 → 190) là O(n²). `dedupe` gọi `contains`/`indexOf` trên `ArrayList` trong vòng lặp: mỗi lần O(n), cả vòng O(n²).
- 15 phút: nâng timeout hoặc chia job theo ngày để chạy qua đêm nay; ghi lại ngưỡng: 800.000 dòng sẽ mất khoảng 13 phút.
- Sửa gốc: dùng `LinkedHashSet` (bỏ trùng, giữ thứ tự) hoặc `HashSet` để kiểm "đã thấy chưa"; cả vòng còn O(n). Thêm benchmark 400.000 dòng vào CI và mục checklist review "không `List.contains` trong vòng lặp".
::::

::::deep[Bài luyện: in mảng theo thứ tự lớn nhất, nhỏ nhất, lớn nhì, nhỏ nhì, lời giải]
Đề: cho mảng `n` số nguyên phân biệt (`1 ≤ n ≤ 1000`), in ra theo thứ tự: lớn nhất, nhỏ nhất, lớn thứ hai, nhỏ thứ hai, ... Ví dụ `{9, 7, 12, 8, 6, 5}` cho ra `12 5 9 6 8 7`.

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

O(n log n) do bước sort, hai con trỏ chỉ O(n). Với `n ≤ 1000` thì tự viết insertion sort cũng chạy kịp (khoảng 10⁶ phép), một chỗ hợp lý để dùng lại thuật toán ở trên. Cấu trúc dữ liệu đi cùng các thuật toán này ở [Cấu trúc dữ liệu](/posts/cau-truc-du-lieu).
::::

## Ghi nhớ

- [ ] Đọc Big-O của code có vòng lồng, vòng nối tiếp, vòng chia đôi, kể cả vòng ẩn trong `contains`.
- [ ] Ước lượng thời gian bằng `n` thật × Big-O ÷ 10⁸ phép/giây.
- [ ] Nhận ra O(n²) từ số liệu: dữ liệu gấp đôi, thời gian gấp bốn.
- [ ] Đổi vòng lồng thành `HashMap` dựng trước, hoặc sắp xếp rồi quét.
- [ ] Worst case, average case và amortized (ví dụ `ArrayList.add`); nói rõ mình tính auxiliary space.
- [ ] Vì sao selection sort không stable, vì sao insertion sort vẫn có trong JDK, lỗi `a[i]` thay vì `a[min]`.
- [ ] Hỏi AI Big-O của từng vòng lặp và `n` thật trước khi nhận code chạy trên dữ liệu lớn.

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

