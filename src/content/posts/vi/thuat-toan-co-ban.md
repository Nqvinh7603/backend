---
title: "Thuật toán cơ bản: Big-O và ba thuật toán sắp xếp O(n²)"
description: "Job đối soát chạy 1 giây trên staging, lên production dữ liệu gấp 100 thì mất 3 tiếng. Đếm số lần so sánh để hiểu Big-O, gỡ hai vòng lặp lồng nhau bằng HashMap, rồi xem ba cách sắp xếp cơ bản khác nhau ở đâu."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [big-o, time-complexity, insertion-sort, bubble-sort, selection-sort, stable-sort]
---

> Cụm bài **Thuật toán cơ bản**: **1. Big-O và sắp xếp O(n²)** · [2. Đệ quy và tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan) · [3. Merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2)

:::summary
Big-O cho biết dữ liệu tăng thì số việc phải làm tăng nhanh cỡ nào. Hai vòng lặp lồng nhau trên cùng dữ liệu là O(n²), dữ liệu gấp đôi thì lâu gấp bốn, và thường gỡ được bằng một `HashMap` dựng sẵn. Đi làm thì gọi `List.sort`, còn ba cách sắp xếp ở cuối bài là để hiểu và để trả lời phỏng vấn.
:::

::::sheet
### Big-O đếm số bước theo kích thước đầu vào
**Big-O** cho biết số bước tăng nhanh cỡ nào khi đầu vào `n` lớn lên. Nó bỏ hằng số và chỉ giữ số hạng tăng nhanh nhất.

- `3n + 5` thành O(n)
- `n² + 100n + 7` thành O(n²)
- Độ phức tạp bộ nhớ thường chỉ tính **bộ nhớ phụ**
- Merge sort cần O(n) bộ nhớ phụ, insertion sort cần O(1)

### Đọc Big-O từ vòng lặp trong code
Hai vòng lặp nối tiếp thì cộng, lồng nhau thì nhân. Vòng chạy số lần cố định là hằng số, mỗi bước bỏ một nửa là O(log n).

| Dạng code | Kết quả |
| --- | --- |
| Hai vòng lồng, mỗi vòng `n` | O(n²) |
| Vòng trong luôn 20 lần | O(n) |
| Mỗi bước bỏ một nửa | O(log n) |

### Đoán Big-O bằng cách gấp đôi dữ liệu
Chạy với `n` rồi với `2n` và so thời gian. Java làm khoảng 10⁸ phép đơn giản mỗi giây, nên O(n²) với `n = 10⁶` mất gần 3 tiếng.

| Big-O | Khi `n` gấp đôi |
| --- | --- |
| O(log n) | thêm một bước |
| O(n) | gấp đôi |
| O(n²) | gấp bốn |

### So sánh insertion, bubble và selection sort
Cả ba đều O(n²), khác nhau ở trường hợp tốt nhất, số lần swap và tính **stable**, tức là giữ thứ tự các khoá bằng nhau.

```mermaid
flowchart TD
  I["Insertion: chèn vào đoạn đã sắp"] --> I2["Stable, tốt nhất O(n)"]
  B["Bubble: đổi cặp kề nhau"] --> B2["Stable, swap nhiều nhất"]
  S["Selection: chọn nhỏ nhất"] --> S2["Không stable, tối đa n-1 swap"]
```

### Khi nào dùng insertion sort
Insertion sort gần O(n) với dữ liệu gần có thứ tự. JDK dùng nó cho đoạn ngắn vài chục phần tử.

- Insertion sort hợp với mảng nhỏ hoặc gần có thứ tự
- Selection sort chỉ hợp khi ghi rất đắt
- Bubble sort gần như không có dịp dùng
- Đi làm thì gọi `List.sort` hoặc `Arrays.sort`

### Ghi nhớ
- O(n log n) chạy tốt với `n = 10⁶`, O(n²) chỉ nên tới khoảng `10⁴`.
- Cơ số của log không quan trọng trong Big-O.
- Tổng `1 + 2 + ... + n = n(n+1)/2` vẫn là O(n²).
- `ArrayList.add` là O(1) amortized dù có resize.
### Điểm phỏng vấn
- Vì sao Big-O bỏ hằng số? → Nó chỉ xét tốc độ tăng khi `n` lớn.
- Vì sao selection sort không stable? → Vì swap xa có thể vượt qua phần tử bằng nó.
- Vì sao thư viện vẫn dùng insertion sort? → Nó ít overhead trên đoạn ngắn.
### Lỗi thường gặp
- Selection sort so với `a[i]` thay vì `a[min]`, nên sắp sai `[3, 1, 2]`.
- Đo một lần trên một máy rồi kết luận độ phức tạp.
- Trả lời space complexity mà không nói có tính input hay không.
::::

Job đối soát so từng giao dịch của hệ thống với sao kê ngân hàng. Trên staging, mỗi bên 10.000 dòng, job xong trong 1 giây. Lên production, mỗi bên 1 triệu dòng. Dữ liệu gấp 100 thì đoán là chưa tới hai phút, nhưng nó chạy khoảng 3 tiếng.

## Đếm số phép so sánh để tính Big-O

**Hai vòng lặp lồng nhau trên cùng cỡ dữ liệu là O(n²): dữ liệu gấp 100 thì việc gấp 10.000.**

```java
for (Txn t : txns)
    for (BankLine b : lines)
        if (b.ref().equals(t.ref())) match(t, b);
```

Java làm được cỡ 100 triệu phép đơn giản mỗi giây. 1 triệu nhân 1 triệu là 1.000 tỉ lần so, chia ra 10.000 giây, gần 3 tiếng. Phép chia này làm được trước khi viết code.

| Big-O | n = 1.000 | n = 1 triệu | 1 triệu dòng mất |
| --- | --- | --- | --- |
| O(log n) | ~10 | ~20 | tức thì |
| O(n) | 1.000 | 1 triệu | 0,01 giây |
| O(n log n) | ~10.000 | ~20 triệu | 0,2 giây |
| O(n²) | 1 triệu | 1.000 tỉ | khoảng 3 tiếng |

Big-O bỏ hết hằng số, `3n + 5` cũng chỉ ghi là O(n), vì nó chỉ xét việc tăng nhanh cỡ nào. Khi n chỉ vài chục thì cứ viết cách dễ đọc nhất.

## Đọc Big-O từ vòng lặp và list.contains()

**Vòng lặp nối nhau thì cộng, lồng nhau thì nhân, và `list.contains()` cũng là một vòng lặp.**

| Trong code | Big-O |
| --- | --- |
| Hai vòng đứng nối nhau | n + n, vẫn là O(n) |
| Vòng này nằm trong vòng kia | O(n²) |
| Mỗi bước bỏ một nửa, như mở từ điển ở giữa | O(log n), một triệu từ chỉ 20 lần mở |
| `contains`, `indexOf`, `removeAll` trong vòng lặp | O(n²), vì bên trong chúng đi hết danh sách |

Code AI viết hay có kiểu cuối cùng, nên khi duyệt hãy tìm `contains` trong vòng lặp trước.

## Thay hai vòng lặp lồng nhau bằng HashMap

**Dựng sẵn một `HashMap` rồi tra theo mã thì job từ 3 tiếng còn dưới 1 giây, đổi lại tốn bộ nhớ cho bảng.**

```java
Map<String, BankLine> byRef = new HashMap<>(lines.size() * 2);
for (BankLine b : lines) byRef.put(b.ref(), b);
for (Txn t : txns) {
    BankLine b = byRef.get(t.ref());
    if (b != null) match(t, b);
}
// 1 triệu mỗi bên: từ 1.000 tỉ phép còn khoảng 2 triệu, chạy dưới 1 giây
```

`HashMap` tìm giá trị theo khoá gần như trong một bước, nên chỉ cần đi qua mỗi bên một lần. Để ý hai dòng sao kê trùng mã thì bảng chỉ giữ dòng sau. Dữ liệu có thể trùng thì cho mỗi khoá giữ một danh sách.

## Đoán Big-O bằng cách gấp đôi dữ liệu

**Chưa có code trước mặt thì chạy job với một lượng dữ liệu, rồi gấp đôi, và so hai thời gian.**

```mermaid
flowchart LR
  D["n gấp đôi"] --> L["O(log n): thêm một bước"]
  D --> N["O(n): gấp đôi"]
  D --> Q["O(n²): gấp bốn"]
```

## So sánh insertion sort, selection sort và bubble sort

**Đi làm thì gọi `list.sort` hay `Arrays.sort`, chạy O(n log n). Phải chọn trong ba cách này thì chọn insertion sort.**

| | Cách làm, như xếp bài trên tay | Đặc điểm | Ổn định |
| --- | --- | --- | --- |
| Insertion | Chèn từng lá vào đúng chỗ bên trái | Gần O(n) khi gần có thứ tự. `Arrays.sort` dùng cho đoạn ngắn | Có |
| Selection | Tìm lá nhỏ nhất, đổi chỗ với lá đầu, làm lại với phần còn lại | Đổi chỗ ít nhất, luôn phải dò đủ | Không |
| Bubble | Đổi hai lá cạnh nhau sai thứ tự, lặp tới khi hết | Đổi chỗ nhiều nhất, hầu như không dùng | Có |

Ổn định (stable) nghĩa là hai đơn cùng giá, A trước B, sắp theo giá xong A vẫn đứng trước. Selection đổi chỗ hai lá ở xa nhau nên có thể đưa A ra sau B.

## Bài tập

### Bài 1: Tìm lỗi trong selection sort do AI viết

AI viết hàm dưới, ghi "selection sort, stable, đã test với `[5, 4, 3, 2, 1]`". Test đó xanh thật. Tìm lỗi, nghĩ ra một test làm nó đỏ, rồi sửa.

```java
static void sortFewWrites(int[] a) {
    for (int i = 0; i < a.length - 1; i++) {
        int min = i;
        for (int j = i + 1; j < a.length; j++)
            if (a[j] < a[i]) min = j;
        int tmp = a[i]; a[i] = a[min]; a[min] = tmp;
    }
}
```

::::deep[Lời giải Bài 1]
Nó so với `a[i]` trong khi phải so với `a[min]`. Vì vậy `min` là vị trí cuối cùng có số nhỏ hơn `a[i]`, chưa chắc là số nhỏ nhất. `[5, 4, 3, 2, 1]` tình cờ ra đúng, còn `[3, 1, 2]` ra `[2, 1, 3]`.

Test tốt hơn: tạo 1.000 mảng ngẫu nhiên, sắp bằng hàm này rồi so với bản sao đã qua `Arrays.sort`. Giữ riêng ca `[3, 1, 2]` cho dễ đọc. Sửa thành `if (a[j] < a[min]) min = j;`.

Lời mô tả cũng sai: selection sort không ổn định. Gọi hai số 2 là 2a và 2b, `[2a, 2b, 1]` sẽ thành `[1, 2b, 2a]`.
::::

### Bài 2: Đoán Big-O của job từ thời gian chạy

Job xuất báo cáo đêm chạy 100.000 dòng mất 12 giây, 200.000 dòng mất 48 giây. Tuần này có 400.000 dòng, job bị ngắt ở giới hạn 180 giây; chạy tay không giới hạn thì hết 190 giây. Một nhân CPU ở mức 100%. Công cụ đo (profiler) cho thấy 90% thời gian nằm ở `ArrayList.indexOf`, trong hàm `ReportService.dedupe`. Từ các con số đó bạn đoán được gì? Nêu việc làm ngay cho đêm nay và cách sửa gốc.

::::deep[Lời giải Bài 2]
12, 48, 190: dữ liệu gấp đôi, thời gian gấp bốn, vậy là O(n²). `dedupe` bỏ dòng trùng bằng cách gọi `indexOf` trong vòng lặp, mỗi lần dò lại cả danh sách.

Đêm nay thì nâng giới hạn thời gian hoặc chia job theo ngày để chạy cho xong. Ghi lại rằng lần gấp đôi kế tiếp sẽ mất khoảng 13 phút, để không ai coi việc nâng giới hạn là đã sửa.

Sửa gốc: dùng `LinkedHashSet`, nó bỏ trùng và giữ thứ tự, cả vòng còn O(n). Thêm một test với 400.000 dòng.
::::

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
