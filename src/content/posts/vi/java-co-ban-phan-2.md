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

Một shop cần in hoá đơn có cộng 10% VAT, nên có hàm này:

```java
void applyVat(long[] prices) {
    for (int i = 0; i < prices.length; i++) {
        prices[i] = prices[i] * 110 / 100;
    }
}
```

In xong hoá đơn, chương trình lưu `prices` vào database. Sáng hôm sau, 3.000 đơn đang ghi giá 110.000 thay vì 100.000.

Cùng tuần đó, nút xoá giỏ hàng gọi hàm dưới đây, chạy xong giỏ vẫn còn nguyên 3 món:

```java
void clear(List<String> cart) {
    cart = new ArrayList<>();      // một giỏ mới, rỗng
}
```

Hàm trên sửa thứ không ai nhờ nó sửa. Hàm dưới thì không sửa nổi thứ duy nhất nó phải sửa.

## Đọc hàm applyVat

Hàm (method) là một đoạn code có tên, gọi tên là nó chạy. Trong ngoặc tròn là tham số, thứ mà người gọi phải đưa vào. `long[] prices` là một mảng số nguyên, tức một dãy số đánh thứ tự từ 0. Chữ `void` cho biết hàm này không trả lại gì. Hàm có trả thì ghi kiểu ở đó, và dùng `return` để đưa kết quả ra.

Bên trong là vòng lặp `for`. Ba mảnh trong ngoặc của nó đọc là: bắt đầu với `i` bằng 0, còn lặp khi `i` nhỏ hơn số phần tử, sau mỗi lượt thì tăng `i` lên 1. Viết `<=` thay cho `<` là đi quá phần tử cuối, chương trình dừng với `ArrayIndexOutOfBoundsException`. Chỉ cần đọc từng phần tử thì viết `for (long p : prices)` cho gọn.

Chưa biết phải lặp bao nhiêu lần thì dùng `while`, còn đúng điều kiện là còn chạy. Đoạn này định in các số lẻ dưới 10:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // số chẵn: bỏ qua, sang lượt sau
    IO.println(i);
    i++;
}
```

Nó không in gì và chạy mãi. `continue` bỏ hết phần còn lại của lượt, kể cả `i++`, nên lượt sau `i` vẫn bằng 0 và lại bị bỏ qua. Trong `while`, trước mỗi `continue` hãy nhìn xem biến đếm đã tăng chưa. Muốn thoát hẳn vòng lặp thì dùng `break`.

## Tờ giấy ghi địa chỉ nhà

Quay lại hai lỗi đầu bài. Lúc bạn gọi hàm, Java chép giá trị bạn đưa vào tham số. Đưa một con số thì hàm có bản chép của con số đó, nó đổi thế nào thì số của bạn vẫn vậy. Với mảng, danh sách và các object khác, biến chỉ giữ địa chỉ của dữ liệu trong bộ nhớ, nên thứ được chép là địa chỉ.

Hình dung bạn photo tờ giấy ghi địa chỉ nhà rồi đưa cho thợ sơn. Thợ sơn lại tường thì về nhà bạn thấy tường đổi màu. Còn nếu thợ gạch địa chỉ trên bản photo rồi ghi địa chỉ khác, tờ giấy trong túi bạn không đổi, nhà bạn cũng không đi đâu.

`applyVat` đã sơn nhà của người gọi. `clear` thì chỉ viết lại bản photo. Thử cả hai kiểu với một đoạn ngắn:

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

Cách truyền này tên là pass-by-value (truyền theo giá trị). Phỏng vấn hỏi thì trả lời: Java luôn truyền theo giá trị, với object thì giá trị đó là địa chỉ.

Giờ sửa được rồi. `clear` chỉ cần gọi `cart.clear()`, xoá các món trong chính cái giỏ đó. `applyVat` thì mình cho tạo một mảng mới, ghi giá có VAT vào đó rồi trả về, bảng giá gốc để yên. Chỉ khi dữ liệu quá lớn, không muốn chép, mình mới sửa tại chỗ, và đặt tên cho lộ ra như `applyVatInPlace`.

## Nơi cất các bản chép

Mỗi lần một hàm được gọi, Java dành riêng cho lần gọi đó một khoang nhớ để cất tham số và các biến khai báo bên trong. Khoang này gọi là stack frame. Hàm này gọi hàm kia thì khoang mới xếp lên trên khoang cũ, chạy xong thì được dỡ đi, và cả chồng gọi là call stack. Vì vậy biến khai báo trong hàm thì hết hàm là mất. Mảng và object nằm ở vùng khác, gọi là heap, hàm nào có địa chỉ cũng tới được.

```mermaid
flowchart LR
  C["Caller: data"] -->|"sao chép tham chiếu"| F["Frame mới: arr"]
  C --> H[("Object trên heap")]
  F --> H
  F -. "arr = new ..." .-> N[("Object mới")]
```

Trong hình, "caller" là hàm gọi, còn "tham chiếu" là tên gọi đúng của cái địa chỉ nãy giờ.

Chồng khoang nhớ này có giới hạn, thường là 1 hoặc 2 MB tuỳ máy. Một hàm có thể gọi lại chính nó, gọi là đệ quy (recursion), và mỗi lần gọi lại thêm một khoang. Thử một hàm không làm gì ngoài gọi lại mình trên JDK 25, máy Mac: sau khoảng 36.000 lần thì chương trình dừng với `StackOverflowError`. Đi qua chục tầng thư mục thì đệ quy ngắn và dễ đọc. Khi số tầng phụ thuộc vào dữ liệu người khác đưa vào, hãy viết bằng vòng lặp.

Mảng và danh sách còn vài cái bẫy riêng khi so sánh và sao chép, để ở [phần 6](https://steelreed.com/posts/mang-va-chuoi-java/).

## Bài tập

### Bài 1: Hàm "chỉ tính, không sửa gì"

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

### Bài 2: Cây danh mục làm job dừng

Một job tính độ sâu của cây danh mục sản phẩm chạy ổn 6 tháng. Hôm nay nó dừng với `java.lang.StackOverflowError`, và dòng `CategoryService.depth(CategoryService.java:42)` lặp lại hàng nghìn lần trong thông báo lỗi. Hôm qua có người nhập 20.000 danh mục từ file của đối tác. Chuyện gì đã xảy ra, làm gì trước, và sửa hẳn thế nào?

::::deep[Lời giải Bài 2]
`depth` là hàm đệ quy, đi từ một danh mục lên danh mục cha rồi lên tiếp. File mới có thể chứa một chuỗi cha con rất dài. Khả năng nữa là có vòng: A là cha của B, B lại là cha của A, và hàm đi mãi không tới đỉnh.

Trước mắt, tìm vòng bằng SQL (`WITH RECURSIVE`, có giới hạn số tầng), gỡ các dòng hỏng hoặc tạm tắt job.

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

Sách *Introduction to Java Programming and Data Structures* (Y. Daniel Liang, bản 11) là tài liệu tốt nếu muốn đọc thêm.
