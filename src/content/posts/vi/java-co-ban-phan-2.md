---
title: "Java cơ bản: vòng lặp, hàm, call stack và pass-by-value"
description: "Hàm cộng VAT để in hoá đơn làm 3.000 đơn lưu sai giá, còn hàm xoá giỏ hàng thì chẳng xoá gì. Hai lỗi trái ngược có chung một lời giải thích, và để tới được đó cần biết vòng lặp, hàm và call stack."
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
Khi gọi hàm, Java chép giá trị bạn đưa vào biến riêng của hàm. Với mảng hay object thì thứ được chép là địa chỉ, nên hàm sửa được dữ liệu bên trong nhưng không đổi được biến của bạn sang chỗ khác. Mỗi lời gọi chiếm một khoảng bộ nhớ, nên hàm tự gọi lại mình quá nhiều lần sẽ làm chương trình dừng.
:::

::::sheet
### Vòng lặp while, do-while và for
Vòng lặp cần điều kiện dừng và một lệnh làm điều kiện đó thay đổi. Ba kiểu khác nhau ở lúc kiểm tra điều kiện.

| Vòng lặp | Kiểm tra điều kiện | Số lần chạy tối thiểu |
| --- | --- | --- |
| `while` | trước mỗi lượt | 0 |
| `do-while` | sau mỗi lượt | 1 |
| `for` | trước mỗi lượt | 0 |

### break, continue và vòng lặp lồng nhau
`break` thoát hẳn vòng lặp gần nhất, còn `continue` bỏ phần còn lại của lượt. Sau `continue`, `for` vẫn chạy `i++`, còn `while` kiểm tra điều kiện ngay.

- `continue` trong `while` có thể bỏ qua `i++`, gây lặp vô hạn
- Hai vòng lặp lồng nhau thường là O(n²)
- Với n = 10⁵, O(n²) là 10¹⁰ phép tính, rất chậm
- Lồng quá 3 tầng thì nên tách hàm hoặc đổi thuật toán

### Hàm và call stack
Mỗi lời gọi hàm thêm một **stack frame** chứa tham số và biến cục bộ vào stack của thread. Hàm chạy xong thì frame được lấy ra, vào sau ra trước (LIFO).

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

### Stack, heap và phạm vi của biến
Mỗi thread có stack riêng, mặc định 1 MB trên Linux/x64 và 2 MB trên AArch64, chỉnh bằng `-Xss`. Object nằm trên **heap** mà mọi thread dùng chung.

- Biến cục bộ chỉ dùng được trong khối `{}` khai báo nó
- Hai vòng `for` tách rời đều dùng được tên `i`
- Lambda chỉ dùng biến cục bộ không bị gán lại (effectively final)

### Java chỉ có pass-by-value
Java luôn **pass-by-value**, và với object thì giá trị được chép là **tham chiếu**. Hàm sửa nội dung object thì nơi gọi thấy, gán lại tham số thì không.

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
- Mỗi lời gọi chiếm một frame, đệ quy quá sâu gây `StackOverflowError`.
- Truyền object vào hàm là truyền bản sao của địa chỉ.
### Điểm phỏng vấn
- Java pass-by-value hay pass-by-reference? → Luôn pass-by-value, với object thì chép tham chiếu.
- Stack khác heap thế nào? → Stack riêng từng thread, chứa frame. Heap dùng chung, chứa object, do GC dọn.
- Khi nào đổi đệ quy sang vòng lặp? → Khi độ sâu tăng theo input, vì Java không tối ưu tail call.
### Lỗi thường gặp
- Xoá phần tử List trong for-each, ném `ConcurrentModificationException`.
- Viết hàm sửa dữ liệu đầu vào mà tên hàm không cho biết.
- Viết `a * b / gcd(a, b)` dễ tràn số, nên chia trước rồi nhân.
::::

Một shop cần in hoá đơn có cộng 10% VAT, nên có hàm này:

```java
void applyVat(long[] prices) {
    for (int i = 0; i < prices.length; i++) {
        prices[i] = prices[i] * 110 / 100;
    }
}
```

In xong, chương trình lưu `prices` vào database. Sáng hôm sau, 3.000 đơn ghi giá 110.000 thay vì 100.000. Cùng tuần đó, nút xoá giỏ hàng gọi hàm dưới đây mà giỏ vẫn còn nguyên 3 món:

```java
void clear(List<String> cart) {
    cart = new ArrayList<>();      // một giỏ mới, rỗng
}
```

## Cú pháp hàm và vòng lặp for, while

**Biết trước số lượt thì dùng `for`, chưa biết thì dùng `while` và tự lo tăng biến đếm.**

| Phần của `applyVat` | Nghĩa |
| --- | --- |
| `long[] prices` | Tham số người gọi phải đưa vào, ở đây là một mảng số nguyên đánh thứ tự từ 0 |
| `void` | Hàm không trả lại gì. Hàm có trả thì ghi kiểu ở đó và dùng `return` |
| `int i = 0; i < prices.length; i++` | Bắt đầu từ 0, lặp khi `i` còn nhỏ hơn số phần tử, mỗi lượt tăng 1 |

Viết `<=` thay cho `<` là gặp `ArrayIndexOutOfBoundsException`. Chỉ đọc từng phần tử thì viết `for (long p : prices)` cho gọn.

Đoạn `while` này định in các số lẻ dưới 10:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // số chẵn: bỏ qua, sang lượt sau
    IO.println(i);
    i++;
}
```

Nó không in gì và chạy mãi. `continue` bỏ hết phần còn lại của lượt, kể cả `i++`, nên `i` cứ bằng 0. Muốn thoát hẳn vòng lặp thì dùng `break`.

## Java truyền tham số theo giá trị (pass-by-value)

**Java chép giá trị vào tham số. Với mảng và object, giá trị đó là địa chỉ, nên hàm sửa được dữ liệu bên trong.**

```java
void swap(int a, int b)   { int t = a; a = b; b = t; }                      // đổi hai bản chép
void swapFirst(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; }  // sơn nhà
void reassign(int[] arr)  { arr = new int[]{0, 0}; }                        // viết lại bản photo

void main() {
    int x = 1, y = 2;
    swap(x, y);            // x vẫn là 1, y vẫn là 2
    int[] data = {10, 20};
    swapFirst(data);       // data là [20, 10]
    reassign(data);        // data vẫn là [20, 10]
}
```

| Hàm làm gì | Nơi gọi có thấy không |
| --- | --- |
| Đổi tham số kiểu số | Không, vì đó là bản chép |
| Sửa phần tử của mảng, như `applyVat` | Có, vì đi theo địa chỉ tới đúng mảng đó |
| Gán địa chỉ mới cho tham số, như `clear` | Không, biến của nơi gọi vẫn giữ địa chỉ cũ |

Giống như bạn photo tờ giấy ghi địa chỉ nhà rồi đưa thợ sơn. Thợ tới sơn thì nhà bạn đổi màu, còn ghi địa chỉ khác lên bản photo thì tờ gốc vẫn vậy.

Cách sửa hai lỗi đầu bài:

- `clear` gọi `cart.clear()` để xoá món trong chính giỏ đó.
- `applyVat` ghi giá có VAT vào một mảng mới rồi trả về. Dữ liệu quá lớn, không muốn chép thì mới sửa tại chỗ và đặt tên rõ, như `applyVatInPlace`.

## Call stack, stack frame và heap

**Mỗi lời gọi hàm chiếm một stack frame, nên hàm tự gọi lại mình quá nhiều lần sẽ làm chương trình dừng.**

```mermaid
flowchart LR
  C["Caller: data"] -->|"sao chép tham chiếu"| F["Frame mới: arr"]
  C --> H[("Object trên heap")]
  F --> H
  F -. "arr = new ..." .-> N[("Object mới")]
```

| Vùng nhớ | Chứa gì | Khi hàm chạy xong |
| --- | --- | --- |
| Stack frame | Tham số và biến khai báo trong hàm | Bị dỡ đi |
| Heap | Mảng và object | Hàm nào có địa chỉ (tham chiếu, reference) vẫn tới được |

Các frame xếp chồng lên nhau gọi là call stack, thường giới hạn 1 hoặc 2 MB tuỳ máy. Một hàm chỉ gọi lại chính nó (đệ quy, recursion), thử trên JDK 25 máy Mac, dừng với `StackOverflowError` sau khoảng 36.000 lần.

Thư mục lồng nhau chục tầng thì đệ quy ngắn và dễ đọc. Số tầng phụ thuộc dữ liệu người khác đưa vào thì viết vòng lặp. [Phần 6](https://steelreed.com/posts/mang-va-chuoi-java/) nói về so sánh và sao chép mảng.

## Bài tập

### Bài 1: Viết test kiểm tra hàm withVat có sửa mảng đầu vào

Bạn nhờ AI viết lại hàm cộng VAT. Nó đưa bản này và ghi "không đổi dữ liệu đầu vào". Đúng không? Nghĩ ra một test để biết chắc, rồi sửa.

```java
static long[] withVat(long[] prices) {
    for (int i = 0; i < prices.length; i++) prices[i] = prices[i] * 110 / 100;
    return prices;
}
```

::::deep[Lời giải Bài 1]
Không đúng. Hàm có `return` nên trông như trả về mảng mới, nhưng nó sửa thẳng mảng nhận vào rồi trả lại chính mảng đó. Vẫn là lỗi của `applyVat`.

Test: `long[] p = {100_000}; withVat(p); assertEquals(100_000, p[0]);`. Dòng cuối nói rằng giá gốc phải còn 100.000, và nó báo sai vì `p[0]` đã thành 110.000.

Sửa: tạo `long[] out = new long[prices.length];`, trong vòng lặp ghi vào `out[i]`, cuối hàm `return out`.
::::

### Bài 2: StackOverflowError khi tính độ sâu cây danh mục

Một job tính độ sâu của cây danh mục sản phẩm chạy ổn 6 tháng. Hôm nay nó dừng với `java.lang.StackOverflowError`, và dòng `CategoryService.depth(CategoryService.java:42)` lặp lại hàng nghìn lần trong thông báo lỗi. Hôm qua có người nhập 20.000 danh mục từ file của đối tác. Chuyện gì đã xảy ra, làm gì trước, và sửa hẳn thế nào?

::::deep[Lời giải Bài 2]
`depth` là hàm đệ quy, đi từ một danh mục lên danh mục cha rồi lên tiếp. File mới có thể chứa một chuỗi cha con rất dài. Khả năng nữa là có vòng: A là cha của B, B lại là cha của A, và hàm đi mãi không tới đỉnh.

Trước mắt, tìm vòng bằng SQL (`WITH RECURSIVE`, có giới hạn số tầng), sửa các dòng sai hoặc tạm tắt job.

Sửa hẳn thì viết lại bằng vòng lặp và ghi nhớ những danh mục đã đi qua, gặp lại cái cũ là biết có vòng. Lúc nhập file cũng nên kiểm luôn: không nhận vòng, không nhận cây sâu quá mức hợp lý, chẳng hạn 10 tầng.
::::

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