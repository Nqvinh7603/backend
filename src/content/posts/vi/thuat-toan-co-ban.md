---
title: "Thuật toán cơ bản: Big-O và ba thuật toán sắp xếp O(n²)"
description: "Vì sao code chạy 1 giây trên staging lại mất 3 tiếng trên production: đọc Big-O bằng trực giác, phép thử nhân đôi, ước lượng 10⁸ phép mỗi giây, ba thuật toán sắp xếp O(n²) và cách duyệt độ phức tạp của code AI viết."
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
```mermaid
flowchart LR
  D["n gấp đôi"] --> L["O(log n): thêm một bước"]
  D --> N["O(n): gấp đôi"]
  D --> Q["O(n²): gấp bốn"]
```

- **Big-O** trả lời "dữ liệu tăng thì chi phí tăng nhanh cỡ nào", không trả lời "chạy mất mấy giây".
- Đọc từ code: nối tiếp thì **cộng**, lồng nhau thì **nhân**, chia đôi mỗi bước là O(log n).
- **Phép thử nhân đôi**: `n` gấp đôi mà thời gian gấp bốn thì gần như chắc có vòng lồng O(n²).
- Ước lượng nhanh: Java làm khoảng **10⁸ phép đơn giản mỗi giây**; O(n²) với `n = 10⁶` mất cỡ 3 tiếng.
- Ba sort O(n²) chỉ còn để hiểu stable và insertion sort trong JDK; code thật gọi `Arrays.sort` hoặc `List.sort`.

**Đọc tiếp nếu:** bạn sắp duyệt code AI viết có vòng lặp trên dữ liệu lớn.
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

## 1. Vấn đề

Job đối soát 10.000 giao dịch với 10.000 dòng sao kê chạy 1 giây trên staging. Production có 1 triệu mỗi bên: gấp 100 lần dữ liệu, nhưng job chạy khoảng **3 tiếng**, gấp 10.000 lần. Code không sai, chỉ có hai vòng lặp lồng nhau.

## 2. Ý chính

Big-O giống hỏi "thêm khách thì bếp vất vả thêm bao nhiêu", không phải "nấu một món mất mấy phút". Nó bỏ hằng số, giữ số hạng tăng nhanh nhất: `3n + 5` là O(n), `n² + 100n` là O(n²). 

| Big-O | `n = 10³` | `n = 10⁶` | Ở `10⁸` phép/giây |
| --- | --- | --- | --- |
| O(log n) | ~10 | ~20 | tức thì |
| O(n) | 10³ | 10⁶ | 0,01 giây |
| O(n log n) | ~10⁴ | ~2·10⁷ | 0,2 giây |
| O(n²) | 10⁶ | 10¹² | khoảng 3 tiếng |

### 2.1 Ba câu hỏi trước khi viết

1. `n` thật trên production, và sau một năm, là bao nhiêu?
2. Vòng nào chạy trong vòng nào? Kể cả **vòng ẩn**: `list.contains`, `indexOf`, `removeAll` đều là O(n).
3. Câu hỏi bên trong có trả lời nhanh hơn được không: `HashSet`/`HashMap` O(1), hoặc sắp xếp rồi quét?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Ước lượng bằng Big-O | chọn hướng giải, `n` từ 10⁴ trở lên | `n` luôn dưới 100: hằng số và cache quyết định |
| Phép thử nhân đôi | nghi job chậm dần theo dữ liệu | chỉ có một lần đo |

### 2.2 Ba sort O(n²) còn dạy gì?

- **Insertion sort**: tốt nhất O(n) khi gần sắp xếp, stable; JDK vẫn dùng cho đoạn nhỏ bên trong `Arrays.sort`.
- **Selection sort**: ít swap nhất nhưng **không stable**.
- **Amortized**: `ArrayList.add` là O(1) trung bình dù thỉnh thoảng resize. Khi bị hỏi "space complexity", nói rõ mình tính auxiliary space (bộ nhớ thêm, không tính input).

## 3. Trong Java

Cách sửa O(n²) phổ biến nhất: dựng một `HashMap` trước vòng lặp, đổi `n × n` thành `n + n`.

```java
// O(n·m): với mỗi giao dịch, quét lại toàn bộ sao kê
for (Txn t : txns)
    for (BankLine b : lines)
        if (b.ref().equals(t.ref())) match(t, b);

// O(n + m): dựng map một lần, mỗi lần tra O(1)
Map<String, BankLine> byRef = new HashMap<>(lines.size() * 2);
for (BankLine b : lines) byRef.put(b.ref(), b);
for (Txn t : txns) {
    BankLine b = byRef.get(t.ref());
    if (b != null) match(t, b);
}
// 1 triệu mỗi bên: ~10¹² phép thành ~2·10⁶; 3 tiếng thành dưới 1 giây
```

Ngôn ngữ khác: Go `map[string]BankLine`, C# `Dictionary`, Node.js `Map`; trong SQL thì đặt index cho cột join.

## 4. Làm việc với AI

**Giao cho AI:** đổi vòng lồng sang `HashMap`/`HashSet`, sinh dữ liệu test 10⁵–10⁶ phần tử, benchmark JMH với `n` và `2n`.

**Tự kiểm trong code AI viết:**

- [ ] Không có `contains`, `indexOf`, `remove(Object)` của `List` trong vòng lặp trên cùng dữ liệu.
- [ ] Mỗi vòng lồng có ghi `n` lớn nhất; tích các `n` dưới 10⁸.
- [ ] Không query database hay gọi HTTP trong vòng lặp (N+1).
- [ ] Có ít nhất một test hoặc benchmark ở cỡ dữ liệu production.

## 5. Bài tập

### Bài 1: Selection sort AI viết

AI viết hàm dưới, mô tả "selection sort, stable, đã test với `[5, 4, 3, 2, 1]`". Test đó xanh.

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

Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
- **Lỗi chính**: so với `a[i]` thay vì `a[min]`, nên `min` là vị trí **cuối cùng** nhỏ hơn `a[i]`, không phải nhỏ nhất. `[5, 4, 3, 2, 1]` tình cờ đúng; `[3, 1, 2]` ra `[2, 1, 3]`.
- **Test**: 1.000 mảng ngẫu nhiên, so với bản sao đã qua `Arrays.sort`; thêm riêng ca `[3, 1, 2]`.
- **Sửa**: `if (a[j] < a[min]) min = j;`.
- **Lỗi ở mô tả**: selection sort không stable (`[2a, 2b, 1]` thành `[1, 2b, 2a]`). Cần stable thì dùng insertion sort.
::::

### Bài 2: Đọc sự cố từ số liệu

Job xuất báo cáo đêm: 100.000 dòng mất 12 giây, 200.000 dòng 48 giây, tuần này 400.000 dòng 190 giây và timeout ở 180 giây. CPU một core 100%. Profiler: 90% thời gian ở `ArrayList.indexOf` trong `ReportService.dedupe`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán**: dữ liệu gấp đôi, thời gian gấp bốn (12 → 48 → 190) là O(n²). `dedupe` gọi `indexOf` trên `ArrayList` trong vòng lặp.
- **15 phút**: nâng timeout hoặc chia job theo ngày để chạy qua đêm nay; ghi lại rằng 800.000 dòng sẽ mất khoảng 13 phút.
- **Sửa gốc**: `LinkedHashSet` (bỏ trùng, giữ thứ tự); cả vòng còn O(n). Thêm benchmark 400.000 dòng vào CI.
::::

## Tóm tắt

- Nối tiếp thì cộng, lồng nhau thì nhân, chia đôi là O(log n).
- Ước lượng: `n` thật × Big-O ÷ 10⁸ phép/giây.
- Dữ liệu gấp đôi, thời gian gấp bốn là O(n²).
- Sửa vòng lồng bằng `HashMap` dựng trước, hoặc sắp xếp rồi quét.
- Code thật gọi `Arrays.sort`/`List.sort`, không tự viết sort O(n²).

Đọc thêm: [Cấu trúc dữ liệu](/posts/cau-truc-du-lieu).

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
