---
title: "Java cơ bản: vòng lặp, hàm, call stack và pass-by-value"
description: "Vì sao hàm sửa được mảng của người gọi nhưng gán lại tham số thì không: call stack, stack frame và pass-by-value độc lập ngôn ngữ, rồi vòng lặp, hàm và cách duyệt code AI viết có side effect hay đệ quy sâu."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [loops, call-stack, variable-scope, pass-by-value, recursion]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · **5. Vòng lặp và hàm** · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  C["Caller: data"] -->|"sao chép tham chiếu"| F["Frame mới: arr"]
  C --> H[("Object trên heap")]
  F --> H
  F -. "arr = new ..." .-> N[("Object mới")]
```

- Mỗi lời gọi hàm đẩy một **stack frame**; argument được **sao chép** vào tham số trong frame đó.
- Java **chỉ có pass-by-value**: với object, thứ được sao chép là tham chiếu, nên hai biến cùng trỏ một object.
- Sửa nội dung object thì caller thấy; gán lại tham số thì caller không thấy.
- Đệ quy sâu theo input làm đầy stack (`StackOverflowError`); Java không tối ưu tail-call.
- `continue` trong `while` có thể bỏ qua lệnh tăng biến.

**Đọc tiếp nếu:** bạn từng thấy hàm "chỉ đọc" làm đổi dữ liệu của người gọi, hoặc sắp duyệt code AI viết có đệ quy, vòng `while` hay sửa tham số đầu vào.
:::

::::sheet
### Ba kiểu vòng lặp
Vòng lặp cần **điều kiện dừng** và một lệnh làm điều kiện đó thay đổi. Khác nhau ở lúc kiểm tra điều kiện.

| Vòng | Kiểm tra | Số lần tối thiểu |
| --- | --- | --- |
| `while` | trước thân | 0 |
| `do-while` | sau thân | 1 |
| `for` | khởi tạo; điều kiện; cập nhật | 0 |

### break, continue và lặp lồng
**`break`** thoát hẳn vòng gần nhất, **`continue`** bỏ phần còn lại của lượt. Sau `continue`, `for` chạy `i++` rồi kiểm tra; `while` nhảy thẳng tới điều kiện.

- `continue` trong `while` có thể bỏ qua `i++`: lặp vô hạn
- Hai vòng lồng nhau thường là **O(n²)**
- n = 10⁵ thì 10¹⁰ phép tính, không kịp
- Đừng lồng quá 3 tầng: tách hàm hoặc đổi thuật toán

### Hàm và call stack
Mỗi lời gọi hàm đẩy một **stack frame** (tham số, biến cục bộ, địa chỉ quay về) lên stack của thread; chạy xong thì lấy ra (LIFO).

```mermaid
sequenceDiagram
  participant main
  participant total
  participant tax
  main->>total: gọi, push frame total
  total->>tax: gọi, push frame tax
  tax-->>total: return, pop frame tax
  total-->>main: return, pop frame total
```

### Stack, heap và scope
Mỗi thread có **stack riêng** (mặc định 1 MB trên Linux/x64, 2 MB trên AArch64, chỉnh bằng `-Xss`); đệ quy quá sâu ném `StackOverflowError`. Object nằm trên **heap** dùng chung.

- Biến cục bộ chỉ sống trong khối `{}` khai báo nó
- Hai vòng `for` tách rời đều dùng được tên `i`
- Lambda chỉ dùng biến cục bộ effectively final

### Java chỉ truyền tham trị
Java **chỉ có pass-by-value**: với object, thứ được sao chép là **tham chiếu**. Sửa nội dung thì caller thấy, gán lại tham số thì không.

```java
static void swapFirstTwo(int[] a) {
    int t = a[0]; a[0] = a[1]; a[1] = t;
}
static void reassign(int[] a) { a = new int[]{0, 0}; }

int[] data = {10, 20};
swapFirstTwo(data); // [20, 10]: đổi được
reassign(data);     // vẫn [20, 10]
```

### Ghi nhớ
- `do-while` luôn chạy ít nhất một lần.
- `break` thoát vòng, `return` thoát method, `System.exit` dừng JVM.
- Mỗi lời gọi một frame; đệ quy sâu gây `StackOverflowError`.
- Object truyền vào hàm: bản sao của địa chỉ.
### Điểm phỏng vấn
- Pass-by-value hay by-reference? → Luôn by-value; với object sao chép tham chiếu.
- Stack khác heap? → Stack riêng từng thread chứa frame; heap chung, GC dọn.
- Khi nào đổi đệ quy sang vòng lặp? → Khi độ sâu tăng theo input; Java không tối ưu tail-call.
### Lỗi thường gặp
- Xoá phần tử List trong for-each, ném `ConcurrentModificationException`.
- Hàm âm thầm sửa tham số đầu vào: side effect gây bug.
- Viết `a * b / gcd(a, b)` dễ tràn số; chia trước rồi nhân.
::::

## 1. Vấn đề

Service hoá đơn gọi `applyVat(prices)` để in bản có VAT, rồi lưu `prices` vào database. Hàm sửa thẳng mảng đầu vào, nên **3.000 đơn** lưu 110.000 thay vì 100.000. Cùng tuần, `clear(cart)` viết `cart = new ArrayList<>()` mà giỏ vẫn còn 3 món.

## 2. Ý chính

Gọi hàm là tạo một frame mới và **sao chép** giá trị đối số vào đó. Với object, giá trị ấy là tham chiếu: caller và callee cùng nhìn một object qua hai biến riêng. Như đưa người khác bản photo địa chỉ nhà: họ sơn lại nhà thì bạn thấy; họ sửa địa chỉ trên giấy thì nhà không chuyển đi.

| Trong hàm làm gì | Caller thấy không | Ví dụ |
| --- | --- | --- |
| Gán lại tham số nguyên thuỷ | không | `swap(int a, int b)` |
| Sửa nội dung object qua tham chiếu | **có** | `prices[i] = ...`, `list.sort(...)` |
| Gán tham số sang object khác | không | `cart = new ArrayList<>()` |
| Trả về giá trị mới | chỉ khi caller dùng kết quả | `return withVat(prices)` |

JavaScript và Python hành xử y hệt. Stack của mỗi thread có kích thước cố định (thường 1 MB), nên đệ quy sâu theo input sẽ tràn.

### 2.1 Mỗi hàm, mỗi vòng lặp hỏi gì?

Tham số: đọc, sửa tại chỗ, hay trả bản mới? Để tên hàm trả lời. Vòng lặp, đệ quy: điều gì chắc chắn làm nó dừng?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Sửa input tại chỗ | dữ liệu lớn, tên nói rõ (`sortInPlace`) | caller còn dùng bản gốc; input có thể là `List.of(...)` |
| Trả object mới | mặc định cho code nghiệp vụ | mảng hàng triệu phần tử trên đường nóng đã đo |
| Đệ quy | độ sâu nhỏ, có giới hạn (cây cân bằng) | độ sâu tăng theo input, dữ liệu có thể có vòng |
| Hai vòng lồng nhau | n vài nghìn | n = 10⁵: 10¹⁰ phép tính, dùng `HashMap` hoặc sắp xếp |

## 3. Trong Java

Ba hàm nhỏ chứng minh pass-by-value.

```java
static void swap(int a, int b) { int t = a; a = b; b = t; }                       // chỉ đổi bản sao
static void swapFirstTwo(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; } // sửa object chung
static void reassign(int[] arr) { arr = new int[]{0, 0}; }                          // chỉ đổi bản sao của địa chỉ

int x = 1, y = 2;
swap(x, y);              // x = 1, y = 2: không đổi

int[] data = {10, 20};
swapFirstTwo(data);      // data = [20, 10]
reassign(data);          // data vẫn là [20, 10]

int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // BUG: i không bao giờ tăng nữa, lặp vô hạn
    i++;
}
```

::::deep[Call stack, break/continue có nhãn và lặp lồng]
- Mỗi lời gọi đẩy một frame (tham số, biến cục bộ, địa chỉ quay về) lên stack của thread; xong thì lấy ra theo LIFO. Biến cục bộ chỉ sống trong frame của nó.
- `break` thoát vòng gần nhất; `continue` bỏ phần còn lại của lượt. Với vòng lồng, `outer: for (...) { for (...) { break outer; } }` thoát cả hai.
- `do-while` chạy ít nhất một lần, hợp với "hỏi lại tới khi nhập đúng".
- For-each trên `List` mà xoá phần tử ném `ConcurrentModificationException`; dùng `removeIf` hoặc `Iterator.remove()`.
- Đệ quy: mỗi tầng một frame. 100.000 tầng thường đủ tràn stack 1 MB; tăng `-Xss` chỉ lùi giới hạn, chuyển sang vòng lặp mới chữa được.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh test cho trường hợp biên (mảng rỗng, một phần tử, input immutable), chuyển đệ quy sâu sang vòng lặp.

**Tự kiểm trong code AI viết:**

- [ ] Hàm không âm thầm sửa tham số; nếu sửa thì tên nói rõ.
- [ ] Không có `param = new ...` với ý định đổi object của caller.
- [ ] Mỗi `while` có lệnh làm điều kiện thay đổi trên **mọi** nhánh, kể cả sau `continue`.
- [ ] Đệ quy có độ sâu tối đa rõ ràng, không theo kích thước input.

## 5. Bài tập

### Bài 1: Duyệt hàm "chỉ tính, không sửa gì"

AI viết, mô tả "pure function, không đổi input". Tìm lỗi, nêu test chứng minh, sửa.

```java
static long[] withVat(long[] prices) {
    for (int i = 0; i < prices.length; i++) prices[i] = prices[i] * 110 / 100;
    return prices;
}
```

::::deep[Lời giải Bài 1]
Hàm sửa thẳng mảng đầu vào rồi trả về **chính mảng đó**: caller in bản có VAT và lưu `prices` gốc thì lưu nhầm giá đã cộng VAT. Đây đúng là lỗi ở mục 1.

Test: `long[] p = {100_000}; withVat(p); assertEquals(100_000, p[0]);` đỏ (ra 110.000).

Sửa: tạo mảng mới `long[] out = new long[prices.length];` rồi ghi vào `out`; hoặc `Arrays.stream(prices).map(v -> v * 110 / 100).toArray()`. Nếu cần sửa tại chỗ vì hiệu năng, đặt tên `applyVatInPlace` và trả `void`.
::::

### Bài 2: Đọc sự cố `StackOverflowError`

Job tính cây danh mục chạy ổn 6 tháng, hôm nay chết với `java.lang.StackOverflowError`, stack trace lặp lại `CategoryService.depth(CategoryService.java:42)` hàng nghìn lần. Hôm qua admin import 20.000 danh mục từ file của đối tác. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** `depth` đệ quy theo cha. Hoặc file mới có chuỗi cha-con rất sâu (độ sâu theo input), hoặc có **vòng** (A là cha B, B là cha A) nên đệ quy không bao giờ dừng.
- **15 phút:** tìm vòng bằng SQL (`WITH RECURSIVE` có giới hạn độ sâu); gỡ dữ liệu lỗi hoặc tạm tắt job.
- **Sửa gốc:** viết lại bằng vòng lặp với `ArrayDeque` và tập `visited` để phát hiện vòng; validate khi import (không cho tạo vòng, giới hạn độ sâu, ví dụ 10).
::::

## Tóm tắt

- Java chỉ có pass-by-value; với object, bản sao là tham chiếu.
- Sửa nội dung object thì caller thấy; gán lại tham số thì không.
- Hàm sửa input phải nói rõ trong tên; mặc định trả bản mới.
- Mọi vòng lặp và đệ quy cần điều kiện dừng chắc chắn.

Đọc thêm: [Phần 6: Mảng và chuỗi](/posts/mang-va-chuoi-java).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| infinite loop | /ˈɪnfɪnət luːp/ | vòng lặp vô hạn | "The bug was an infinite loop because the counter was never incremented." |
| off-by-one error | | lỗi lệch một đơn vị | "Using <= instead of < caused an off-by-one error." |
| nested loop | /ˈnestɪd/ | vòng lặp lồng nhau | "Two nested loops give quadratic time complexity." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi hàm | "Each method call pushes a new frame onto the call stack." |
| stack frame | | khung chứa biến cục bộ của một lời gọi | "Local variables live in the stack frame of the current method." |
| scope | /skoʊp/ | phạm vi của biến | "A loop variable goes out of scope when the loop ends." |
| pass-by-value | | truyền tham trị | "Java is strictly pass-by-value; for objects, the reference itself is copied." |
| side effect | /saɪd ɪˈfekt/ | tác dụng phụ (sửa trạng thái bên ngoài) | "A method that mutates its input array has a hidden side effect." |
| time complexity | /kəmˈpleksəti/ | độ phức tạp thời gian | "The sieve reduces the time complexity to O(n log log n)." |
| sentinel value | /ˈsentɪnl/ | giá trị đánh dấu kết thúc input | "The loop stops when the user enters the sentinel value -1." |
| early return | /ˈɜːrli rɪˈtɜːrn/ | thoát hàm sớm | "An early return for invalid input keeps the main logic unindented." |
| parameter / argument | /pəˈræmɪtər/ /ˈɑːrɡjumənt/ | tham số (khai báo) / đối số (lúc gọi) | "The method declares two parameters, and the caller passes two arguments." |
| busy loop | /ˈbɪzi luːp/ | vòng lặp quay liên tục không tiến triển | "Three thread dumps showed the same RUNNABLE line, so it was a busy loop." |

Sách *Introduction to Java Programming and Data Structures* (Y. Daniel Liang, bản 11) là tài liệu tốt nếu muốn đọc thêm.
