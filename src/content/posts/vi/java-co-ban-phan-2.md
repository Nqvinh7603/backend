---
title: "Java cơ bản: vòng lặp, hàm, call stack và pass-by-value"
description: "Vì sao hàm sửa được mảng của người gọi nhưng gán lại tham số thì không: call stack, stack frame và pass-by-value độc lập ngôn ngữ, rồi vòng lặp, hàm và cách duyệt code AI viết có side effect hay đệ quy sâu."
date: 2026-11-17
area: java-core
level: junior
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

- Mỗi lời gọi hàm đẩy một stack frame; argument được **sao chép** vào tham số trong frame đó.
- Java **chỉ có pass-by-value**: với object, thứ được sao chép là tham chiếu, nên hai biến cùng trỏ một object.
- Sửa nội dung object thì caller thấy; gán lại tham số thì caller không thấy.
- Đệ quy sâu theo input làm đầy stack (`StackOverflowError`); Java không tối ưu tail-call.
- Vòng lặp: `continue` trong `while` có thể bỏ qua lệnh tăng biến; hai vòng lồng nhau thường là O(n²).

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

- `continue` trong `while` bỏ qua `i++`: lặp vô hạn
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

## 1. Vấn đề thật

Service hoá đơn gọi `applyVat(prices)` để in bản có VAT, rồi lưu `prices` vào database. Hàm sửa thẳng mảng đầu vào, nên 3.000 đơn lưu 110.000 thay vì 100.000. Cùng tuần, hàm `clear(cart)` viết `cart = new ArrayList<>()` mà giỏ hàng vẫn còn 3 món.

## 2. Vì sao xảy ra

**Ý chính:** gọi hàm là tạo một frame mới và **sao chép** giá trị đối số vào đó. Với object, giá trị ấy là tham chiếu: caller và callee cùng nhìn một object qua hai biến riêng.

```mermaid
flowchart LR
  subgraph main
    d[data: ref]
  end
  subgraph reassign
    p[arr: bản sao của ref]
  end
  H1[(mảng 20, 10)]
  H2[(mảng mới 0, 0)]
  d --> H1
  p -. trước khi gán .-> H1
  p --> H2
```

| Trong hàm làm gì | Caller thấy không | Ví dụ |
| --- | --- | --- |
| Gán lại tham số kiểu nguyên thuỷ | Không | `swap(int a, int b)` |
| Sửa nội dung object qua tham chiếu | **Có** | `prices[i] = ...`, `list.sort(...)` |
| Gán tham số sang object khác | Không | `cart = new ArrayList<>()` |
| Trả về giá trị mới | Chỉ khi caller dùng kết quả | `return withVat(prices)` |

Hình dung: đưa người khác bản photo địa chỉ nhà. Họ sơn lại nhà thì bạn thấy; họ sửa địa chỉ trên giấy thì nhà không chuyển đi.

Mô hình này không riêng Java: JavaScript và Python ("call by sharing") hành xử y hệt; C# và C++ chỉ truyền tham chiếu thật khi ghi rõ `ref` hoặc `&`.

Stack của mỗi thread có kích thước cố định (mặc định 1–2 MB), nên đệ quy sâu theo input sẽ làm tràn.

## 3. Mô hình tư duy

**Ý chính:** với mỗi tham số, hỏi "hàm này đọc, sửa tại chỗ, hay trả bản mới?" và để tên hàm trả lời. Với mỗi vòng lặp hay đệ quy, hỏi "điều gì chắc chắn làm nó dừng, sau bao nhiêu bước?".

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Sửa input tại chỗ | dữ liệu lớn, tên nói rõ (`sortInPlace`), caller sở hữu object | caller còn dùng bản gốc, input có thể là `List.of(...)` |
| Trả object mới | mặc định cho code nghiệp vụ | mảng hàng triệu phần tử trên đường nóng đã đo |
| Đệ quy | độ sâu nhỏ và có giới hạn (cây cân bằng, ~log n) | độ sâu tăng theo input, dữ liệu có thể có vòng |
| Vòng lặp + stack tự quản (`ArrayDeque`) | duyệt cây hay đồ thị sâu tuỳ dữ liệu | đệ quy đã ngắn và rõ |
| `for` có chỉ số | cần vị trí, duyệt hai mảng song song | chỉ đọc lần lượt: for-each |
| Hai vòng lồng nhau | n nhỏ (vài nghìn) | n = 10⁵: 10¹⁰ phép tính, đổi sang `HashMap` hoặc sắp xếp |

Đây là nền cho [cấu trúc dữ liệu](/posts/cau-truc-du-lieu) và [thuật toán](/posts/thuat-toan-co-ban).

## 4. Trong Java

**Ý chính:** ba hàm nhỏ đủ chứng minh pass-by-value; phần còn lại là cú pháp vòng lặp, hàm và scope để tra khi cần.

```java
static void swap(int a, int b) { int t = a; a = b; b = t; }                       // chỉ đổi bản sao
static void swapFirstTwo(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; } // sửa object chung
static void reassign(int[] arr) { arr = new int[]{0, 0}; }                          // chỉ đổi bản sao của địa chỉ

int x = 1, y = 2;
swap(x, y);              // x = 1, y = 2: không đổi

int[] data = {10, 20};
swapFirstTwo(data);      // data = [20, 10]: đổi được, vì hai biến cùng trỏ vào một mảng
reassign(data);          // data vẫn là [20, 10]

int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // BUG: i không bao giờ tăng nữa, lặp vô hạn
    i++;
}
```

Ngôn ngữ khác: Go sao chép struct, slice chia sẻ mảng nền; Node.js và Python giống Java; C# cần `ref`. Code ở mục 4 và mục 6 mình đã chạy trên JDK 21.

::::deep[Vòng lặp: while, do-while, for, for-each và lặp lồng]
Bọc các lệnh cần lặp trong vòng lặp thay vì copy-paste; mọi vòng lặp cần điều kiện dừng và một lệnh làm điều kiện đó thay đổi.

```java
// while: kiểm tra điều kiện TRƯỚC, có thể không chạy lần nào
int countdown = 3;
while (countdown > 0) {
    System.out.println(countdown);
    countdown--;              // quên dòng này là lặp vô hạn
}

// do-while: chạy TRƯỚC rồi mới kiểm tra, luôn chạy ít nhất một lần
Scanner in = new Scanner(System.in);
int choice;
do {
    System.out.print("Chọn 1-3: ");
    choice = in.nextInt();
} while (choice < 1 || choice > 3);
```

Bug hay gặp: **điều kiện sai** (`<=` thay vì `<`, *off-by-one*) hoặc **thân vòng không đổi điều kiện** (lặp vô hạn).

- `do-while` hợp với kiểu "hỏi người dùng cho tới khi nhập hợp lệ".
- *Off-by-one*: lệch một đơn vị.
- Thân rỗng như `while (!ready()) ;` là *chờ bận* (busy-waiting): CPU quay liên tục chỉ để hỏi "xong chưa".

```java
for (int i = 0; i < 5; i++) {          // khởi tạo; điều kiện; cập nhật
    System.out.print(i + " ");
}

int[] prices = {120, 80, 45};
for (int price : prices) {             // for-each: không có chỉ số, không gán lại được phần tử
    System.out.print(price + " ");
}
```

:::tradeoff[`for` có chỉ số vs for-each]{level=junior}
`for` khi cần chỉ số; for-each khi chỉ đọc lần lượt. Với `List`, for-each chạy bằng `Iterator`: xoá trong vòng lặp ném `ConcurrentModificationException`, dùng `list.removeIf(...)`.
:::

```java
for (int i = 1; i <= 9; i++) {
    for (int j = 1; j <= i; j++) {
        System.out.printf("%d×%d=%-3d", j, i, i * j);
    }
    System.out.println();
}
```

Lệnh in chạy `1 + 2 + … + 9 = 45` lần, tức n(n+1)/2: O(n²). Đừng lồng quá 3 tầng; tách hàm hoặc đổi thuật toán (`HashMap`, sắp xếp...). Với n = 10⁵, hai vòng lồng nhau là 10¹⁰ phép tính, không chạy kịp. Bảng cửu chương lưới 9×9 đầy đủ nằm ở bài luyện 3 bên dưới.
::::

::::deep[break, continue, nhãn và hai ví dụ đoán output]
```java
for (int n : numbers) {
    if (n < 0) continue;     // bỏ qua phần còn lại của lượt này
    if (n == 0) break;       // thoát hẳn khỏi vòng lặp
    process(n);
}

outer:
for (int[] row : grid) {
    for (int cell : row) {
        if (cell == target) break outer;   // thoát luôn cả vòng ngoài
    }
}
```

| Lệnh | Tác dụng |
| --- | --- |
| `break` | Thoát vòng gần nhất |
| `break outer` | Thoát vòng có *nhãn* (label, tên đặt trước vòng lặp) `outer` |
| `continue` | Bỏ phần còn lại của lượt hiện tại |

```java
int sum = 0, number = 0;
while (number < 20) {
    number++;
    sum += number;
    if (sum >= 100) break;     // dừng khi tổng chạm 100
}
// number = 14, sum = 105 (1 + 2 + … + 13 = 91 < 100, cộng thêm 14 thì vượt)

sum = 0; number = 0;
while (number < 20) {
    number++;
    if (number == 10 || number == 11) continue;
    sum += number;
}
// sum = 189: tổng 1..20 là 210, trừ đi 10 và 11
```

Ở ví dụ thứ hai, `number++` nằm **trước** `continue` nên vòng `while` không bị kẹt. Đặt nó ở cuối thân vòng lặp là gặp ngay cái bẫy dưới đây.

:::pitfall[`continue` trong `while` có thể bỏ qua lệnh tăng biến và lặp vô hạn]{level=junior}
Sau `continue`, `while`/`do-while` nhảy thẳng tới điều kiện, còn `for` chạy `i++` trước rồi mới kiểm tra. Lệnh tăng biến nằm cuối thân `while` thì lặp vô hạn (xem đoạn code ở đầu mục 4).
:::
::::

::::deep[Hàm (method): các bộ phận, signature, static]
Gom đoạn code làm **một việc** thành hàm để dùng lại, dễ đọc, dễ test; trong Java mọi "function" là **method** vì phải nằm trong class.

```java
//  modifier  kiểu trả về  tên        tham số
    static    double       bmi(double weightKg, double heightM) {
        return weightKg / (heightM * heightM);
    }

static void printReceipt(String customer) {   // void: không trả về gì
    if (customer == null) return;             // return; kết thúc hàm void sớm
    System.out.println("Khách: " + customer);
}
```

**Signature** là tên + kiểu tham số, không gồm kiểu trả về: không overload được hai hàm chỉ khác kiểu trả về. Method `static` gọi qua tên class, method thường qua object ([OOP](/posts/lap-trinh-huong-doi-tuong)).

```java
public static int max(int num1, int num2) {   // method header
    int result = num1 > num2 ? num1 : num2;    // method body: phần trong {}
    return result;                             // return value
}

int z = max(x, y);                             // x, y là argument
```

| Thuật ngữ | Nghĩa | Trong ví dụ |
| --- | --- | --- |
| **Method header** (phần đầu) | modifier, kiểu trả về, tên, danh sách tham số | `public static int max(int num1, int num2)` |
| **Method body** (thân hàm) | các lệnh trong `{}` | hai dòng bên trong |
| **Formal parameter** (tham số, gọi tắt *parameter*) | biến khai báo trong header | `num1`, `num2` |
| **Actual parameter / argument** (đối số) | giá trị truyền vào lúc gọi | `x`, `y` |
| **Method signature** | tên + danh sách kiểu tham số | `max(int, int)` |
| **Return value** | giá trị `return` gửi về chỗ gọi | gán vào `z` |

Argument được sao chép vào parameter, nên Java truyền tham trị.
::::

::::deep[Call stack, stack frame và phạm vi biến]
Mỗi lời gọi đẩy một **stack frame** (tham số, biến cục bộ, địa chỉ quay về) lên stack của thread, xong thì lấy ra: LIFO (last in first out).

```mermaid
sequenceDiagram
  participant main
  participant total
  participant tax
  main->>total: total(items)  [push frame total]
  total->>tax: tax(subtotal)  [push frame tax]
  tax-->>total: return 8.0    [pop frame tax]
  total-->>main: return 108.0 [pop frame total]
```

Kích thước stack mỗi thread chỉnh bằng `-Xss`; mặc định tuỳ nền tảng. Tài liệu lệnh `java` của JDK 25 ghi 1024 KB cho Linux/x64 và macOS/x64, 2048 KB cho Linux/AArch64 và macOS/AArch64, còn Windows tuỳ bộ nhớ ảo. Bản cũ của bài ghi "khoảng 512 KB – 1 MB", không còn đúng với máy AArch64. Đệ quy quá sâu ném `StackOverflowError`.

| Hệ quả | Chi tiết |
| --- | --- |
| Biến cục bộ riêng từng thread | Nằm trên stack, không cần đồng bộ; object nằm trên heap, có thể bị dùng chung |
| Stack trace | Dòng trên cùng là frame được đẩy vào sau cùng |
| Virtual thread (Java 21) | JVM lưu stack trên heap nên tạo được hàng triệu thread; mô hình frame không đổi |
| Chồng đĩa | Đĩa đặt vào sau cùng được lấy ra trước tiên |

Biến cục bộ (kể cả tham số) chỉ sống trong hàm hoặc khối `{}` khai báo ra nó. Biến trong `for (int i...)` chỉ sống trong vòng đó; không đặt trùng tên biến đang còn phạm vi. Biến dùng trong lambda hoặc anonymous class phải *effectively final* (gán đúng một lần).

```java
static void demo() {
    for (int i = 0; i < 3; i++) { }
    for (int i = 0; i < 3; i++) { }   // OK: phạm vi tách rời
    int i = 10;                       // OK: biến i của hai vòng lặp đã hết phạm vi
    // for (int i = 0; ...) { }       // LỖI: i đã tồn tại trong phạm vi này
}
```
::::

::::deep[Pass-by-value: pitfall và sửa tham số đầu vào]
:::pitfall[Java luôn truyền tham trị, kể cả với object]{level=junior}
Kiểu nguyên thuỷ: sao chép con số; mảng, object: sao chép **địa chỉ**. `swap(x, y)` không đổi gì, `swapFirstTwo(data)` đổi được mảng, `reassign(data)` thì không (code ở đầu mục 4).
:::

:::tradeoff[Sửa tham số đầu vào vs trả về giá trị mới]{level=mid}
Hàm âm thầm sửa mảng hoặc list caller truyền vào là *side effect* dễ gây bug: trả về object mới, hoặc ghi rõ trong tên (`sortInPlace`).
:::

Nếu là pass-by-reference thật, `arr = new int[]{0, 0}` đã làm `data` của caller trỏ sang mảng mới; không phải vậy, nên Java chỉ truyền tham trị. *Side effect*: thay đổi trạng thái bên ngoài hàm. Đặc tả Java (JLS §15.12.4.5) mô tả lúc gọi method: tạo frame mới, rồi gán giá trị các argument vào các biến tham số mới tạo; không có bước nào gắn tham số vào chính biến của caller.
::::

::::deep[Luyện cú pháp, bài 1–3: nhập tới 0, đố cộng, bảng cửu chương]
Code đã chạy thử trên JDK 21.

**1. Nhập số tới khi gặp 0, rồi in tổng.**

**2. Đố cộng:** sinh ngẫu nhiên hai số, hỏi tổng tới khi trả lời đúng.

```java
Scanner in = new Scanner(System.in);
long sum = 0;
int n;
do {
    n = Integer.parseInt(in.nextLine().trim());
    sum += n;
} while (n != 0);
System.out.println("Tổng = " + sum);
```

`do-while` hợp ở bài 1 vì luôn phải đọc ít nhất một số. Cộng thêm số 0 cuối cùng không làm thay đổi tổng.

```java
var random = java.util.concurrent.ThreadLocalRandom.current();
int a = random.nextInt(1, 100), b = random.nextInt(1, 100);
Scanner in = new Scanner(System.in);
int attempts = 0;
while (true) {
    System.out.printf("%d + %d = ? ", a, b);
    attempts++;
    if (Integer.parseInt(in.nextLine().trim()) == a + b) break;
    System.out.println("Sai rồi, thử lại.");
}
System.out.println("Đúng sau " + attempts + " lần.");
```

**3. In bảng cửu chương lưới 9×9**: dòng tiêu đề, hàng số 1 … 9, đường kẻ ngang, rồi 9 hàng `i |` theo sau là `i×1 … i×9`. Lệnh in trong cùng chạy 9 × 9 = 81 lần, O(n²).

Hỏi thêm: `for (int i = 0; i < 10; i++)` lồng `for (int j = 0; j < i; j++)` in bao nhiêu lần? Vòng trong chạy 0, 1, …, 9 lần: `0 + 1 + … + 9 = 45`, bằng số ô bảng tam giác ở trên.

```java
static void printTable(int n) {
    System.out.println("Multiplication Table");
    System.out.print("    ");                       // chừa chỗ cho cột nhãn "i | "
    for (int j = 1; j <= n; j++) System.out.printf("%4d", j);
    System.out.println();
    System.out.println("-".repeat(4 + 4 * n));
    for (int i = 1; i <= n; i++) {
        System.out.printf("%d | ", i);
        for (int j = 1; j <= n; j++) System.out.printf("%4d", i * j);
        System.out.println();
    }
}
// printTable(9);
```

```text
Multiplication Table
       1   2   3   4   5   6   7   8   9
----------------------------------------
1 |    1   2   3   4   5   6   7   8   9
2 |    2   4   6   8  10  12  14  16  18
3 |    3   6   9  12  15  18  21  24  27
4 |    4   8  12  16  20  24  28  32  36
5 |    5  10  15  20  25  30  35  40  45
6 |    6  12  18  24  30  36  42  48  54
7 |    7  14  21  28  35  42  49  56  63
8 |    8  16  24  32  40  48  56  64  72
9 |    9  18  27  36  45  54  63  72  81
```

`%4d` căn phải mỗi số trong 4 ô, nên các cột thẳng hàng dù số có một hay hai chữ số. Hàng tiêu đề bắt đầu bằng 4 dấu cách, đúng bằng độ rộng nhãn `"i | "`, để số 1 … 9 nằm ngay trên cột của chúng.

Senior sẽ cải thiện:

- Tính độ rộng cột từ giá trị lớn nhất (`String.valueOf(n * n).length() + 1`) và cả độ rộng nhãn, vì với n ≥ 10 nhãn `"10 | "` dài hơn và các cột sẽ lệch.
- Tách phần dựng bảng thành hàm trả về `String` (dùng `StringBuilder`) để viết unit test được, còn phần in ra console để ở ngoài.
::::

::::deep[Luyện thuật toán, bài 4–9: gcd, palindrome, số nguyên tố, hex, BCNN, ước chẵn]
**4. ƯCLN hai số** (16 và 24 ra 8). Euclid: `gcd(a, b) = gcd(b, a mod b)`, dừng khi `b = 0`. O(log min(a, b)); "thử từng số từ min(a, b) giảm dần" là O(n), chậm hẳn khi số có 9 chữ số.

**5. Palindrome** (xuôi ngược như nhau): `noon` và `et4554te` là true, `radix` là false. Dùng *hai con trỏ* (một từ đầu, một từ cuối, tiến vào giữa): O(n) thời gian, O(1) bộ nhớ.

**6. In 50 số nguyên tố đầu tiên.** **Hay gặp "1, 2, 3, 5…", nhưng 1 không phải số nguyên tố**: số nguyên tố lớn hơn 1 và chỉ có hai ước là 1 và chính nó. Cần mọi số nguyên tố nhỏ hơn N lớn thì dùng **sàng Eratosthenes**, O(N log log N).

**7. Đổi hệ 16 sang hệ 10.** Duyệt trái sang phải, mỗi bước `result = result * 16 + digit` (thuật toán Horner). Đi làm dùng `Integer.parseInt("1A", 16)`; tự viết để hiểu thuật toán.

```java
static long gcd(long a, long b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b != 0) {
        long t = a % b;
        a = b;
        b = t;
    }
    return a;
}
```

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--) {
        if (s.charAt(i) != s.charAt(j)) return false;
    }
    return true;
}
```

Cách `new StringBuilder(s).reverse().toString().equals(s)` ngắn hơn nhưng tốn thêm O(n) bộ nhớ.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int d = 3; (long) d * d <= n; d += 2) {   // ép long để d*d không tràn
        if (n % d == 0) return false;
    }
    return true;
}

static int[] firstPrimes(int count) {
    int[] primes = new int[count];
    int found = 0;
    for (int n = 2; found < count; n++) {
        if (isPrime(n)) primes[found++] = n;
    }
    return primes;   // 2, 3, 5, 7, 11, ..., 229
}
```

```java
static int hexToDecimal(String hex) {
    int result = 0;
    for (char c : hex.toUpperCase().toCharArray()) {
        int digit;
        if (c >= '0' && c <= '9') digit = c - '0';
        else if (c >= 'A' && c <= 'F') digit = c - 'A' + 10;
        else throw new IllegalArgumentException("Ký tự hex không hợp lệ: " + c);
        result = result * 16 + digit;
    }
    return result;   // "1A" -> 26, "FF" -> 255
}
```

**8. ƯCLN và BCNN nhiều cặp số** (tối đa 9 chữ số; dòng đầu là số test). Mẫu: input `2` / `12 34` / `1234 5678` cho output `2 204` / `2 3503326`.

:::pitfall[`a * b / gcd(a, b)` có thể tràn số: chia trước rồi mới nhân]{level=mid}
BCNN của hai số 9 chữ số có thể tới khoảng 10¹⁸: vừa `long`, nhưng tích `a * b` trung gian có thể tràn. **Chia trước rồi mới nhân**: `static long lcm(long a, long b) { return a / gcd(a, b) * b; }`, không viết `a * b / gcd`.
:::

**9. Đếm số ước chẵn của N (N ≤ 10⁹, tối đa 100 test).** Duyệt 1 tới N là 10⁹ × 100 phép tính, quá chậm.

N lẻ thì không có ước chẵn; N chẵn thì mỗi ước chẵn là `2k` với `k` là ước của `N/2`, nên chỉ cần đếm ước của `N/2`: O(√N). Mẫu: N = 9 cho 0 (9 lẻ), N = 8 cho 3 (các ước chẵn 2, 4, 8).

```java
public static void main(String[] args) throws IOException {
    BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
    int t = Integer.parseInt(br.readLine().trim());
    StringBuilder out = new StringBuilder();
    while (t-- > 0) {
        StringTokenizer st = new StringTokenizer(br.readLine());
        long a = Long.parseLong(st.nextToken()), b = Long.parseLong(st.nextToken());
        out.append(gcd(a, b)).append(' ').append(lcm(a, b)).append('\n');
    }
    System.out.print(out);   // gom output rồi in một lần, nhanh hơn nhiều so với println từng dòng
}
```

```java
static int countEvenDivisors(int n) {
    if (n % 2 != 0) return 0;
    int m = n / 2, count = 0;
    for (int d = 1; (long) d * d <= m; d++) {
        if (m % d == 0) count += (d == m / d) ? 1 : 2;
    }
    return count;
}
```

Mình đã đối chiếu `countEvenDivisors` với cách vét cạn cho mọi n < 500.
::::

::::deep[Năm bài vòng lặp ngắn]
Năm bài ngắn: tổng 1 tới 100 bằng `for`; số chẵn từ 2 tới 20 bằng `while`; hỏi mật khẩu bằng `do-while` tới khi đúng; số đầu tiên chia hết cho 7 trong 1..100 bằng `break`; số chẵn từ 1 tới 10 bằng `continue`.

- **Dễ nhầm:** `if (i == 5) break;` in `1 2 3 4`, không phải `1 2 4 5` (đó là ví dụ `continue` bỏ qua 3).
- Hệ thống thật không so sánh mật khẩu dạng chữ: lưu hash (bcrypt, Argon2) rồi để thư viện kiểm tra.

```java
int sum = 0;
for (int i = 1; i <= 100; i++) sum += i;              // 5050, cũng bằng 100 * 101 / 2

int even = 2;
while (even <= 20) { System.out.print(even + " "); even += 2; }

Scanner in = new Scanner(System.in);
String input;
do {
    System.out.print("Mật khẩu: ");
    input = in.nextLine();
} while (!"secret".equals(input));                     // so sánh nội dung bằng equals, không dùng ==
System.out.println("Đăng nhập thành công!");

for (int i = 1; i <= 100; i++) {
    if (i % 7 == 0) { System.out.println(i); break; }  // 7
}

for (int i = 1; i <= 10; i++) {
    if (i % 2 != 0) continue;                          // bỏ số lẻ
    System.out.print(i + " ");                         // 2 4 6 8 10
}
```
::::

::::deep[Lab 02: quản lý điểm số, điểm cần để ý và lời giải]
1. Nhập liên tục điểm 0 tới 10 bằng `do-while`; ngoài khoảng thì báo lỗi và bỏ qua bằng `continue`; `-1` thì dừng. Cộng dồn tổng, đếm số điểm.
2. Menu bằng `switch`. Chọn 1: điểm trung bình làm tròn 2 chữ số. Chọn 2: xếp loại (từ 9: Xuất sắc, từ 8: Giỏi, từ 6,5: Khá, từ 5: Trung bình, dưới 5: Yếu). Chọn 3: thoát bằng `return`.

- `continue` trong `do-while` nhảy tới **điều kiện** `while (score != STOP)`, không quay lại đầu thân vòng lặp. Nhập `-1` thì điều kiện sai, vòng lặp kết thúc mà không cộng `-1` vào tổng.
- Trường hợp biên: nhập `-1` ngay từ đầu thì `count == 0`; chia cho 0 với `double` ra `NaN`, nên phải kiểm tra trước. Menu nằm trong vòng lặp để chọn được nhiều lần.
- Cải tiến của senior: tách `classify` và phép tính trung bình ra để unit test (cả các giá trị biên 5; 6,5; 8; 9). Dùng `enum` cho học lực thay vì chuỗi. Khi chương trình lớn dần, không gọi `return` sâu trong `main`: để `main` chỉ điều phối, logic nằm ở các hàm trả về giá trị.

```java
import java.util.Scanner;

public class Lab02 {
    static final double STOP = -1;

    static String classify(double average) {
        if (average >= 9) return "Xuất sắc";
        else if (average >= 8) return "Giỏi";
        else if (average >= 6.5) return "Khá";
        else if (average >= 5) return "Trung bình";
        else return "Yếu";
    }

    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        double sum = 0;
        int count = 0;
        double score;

        // Tính năng 1: nhập điểm cho tới khi gặp -1
        do {
            System.out.print("Nhập điểm (0-10, -1 để dừng): ");
            String raw = in.nextLine().trim();
            try {
                score = Double.parseDouble(raw);
            } catch (NumberFormatException e) {
                score = Double.NaN;                 // chữ cái, chuỗi rỗng... coi như không hợp lệ
            }
            if (score == STOP) continue;            // continue nhảy tới điều kiện while, điều kiện sai nên dừng
            if (!(score >= 0 && score <= 10)) {     // viết như vậy để NaN cũng rơi vào nhánh này
                System.out.println("Điểm không hợp lệ. Nhập lại.");
                continue;
            }
            sum += score;
            count++;
        } while (score != STOP);

        // Tính năng 2: menu
        while (true) {
            System.out.println("===== MENU =====");
            System.out.println("1. Tính điểm trung bình");
            System.out.println("2. Phân loại học lực");
            System.out.println("3. Thoát");
            System.out.print("Lựa chọn: ");
            switch (in.nextLine().trim()) {
                case "1" -> {
                    if (count == 0) System.out.println("Chưa có điểm nào.");
                    else System.out.printf("Điểm trung bình: %.2f%n", sum / count);
                }
                case "2" -> {
                    if (count == 0) System.out.println("Chưa có điểm nào.");
                    else System.out.println("Học lực: " + classify(sum / count));
                }
                case "3" -> {
                    System.out.println("Tạm biệt!");
                    return;                         // kết thúc main, cũng là kết thúc chương trình
                }
                default -> System.out.println("Lựa chọn không hợp lệ.");
            }
        }
    }
}
```

Chạy với input `9, 5, -3, 11, abc, 8.5, -1` rồi chọn `1`, `2`, `7`, `3`. Kết quả: ba giá trị `-3`, `11`, `abc` bị từ chối; trung bình là `7.50`, xếp loại `Khá`; lựa chọn `7` bị báo không hợp lệ, `3` thoát.
::::

::::deep[Tham khảo]
- Lệnh `java`, tuỳ chọn `-Xss` và kích thước stack mặc định theo nền tảng (JDK 25): [docs.oracle.com/en/java/javase/25/docs/specs/man/java.html](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- JLS §15.12.4.5, tạo frame và truyền argument: [docs.oracle.com/javase/specs/jls/se25/html/jls-15.html](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12.4.5)
- Virtual thread, JEP 444 (JDK 21): [openjdk.org/jeps/444](https://openjdk.org/jeps/444)
::::

## 5. Làm việc với AI

**Ý chính:** AI viết vòng lặp và hàm nhỏ rất nhanh, nhưng hay sửa tham số đầu vào mà vẫn ghi "không đổi input", và hay chọn đệ quy cho dữ liệu sâu tuỳ ý.

**Giao cho AI:** sinh test biên cho vòng lặp (0, 1, n phần tử), chuyển đệ quy sang vòng lặp dùng `ArrayDeque`, chỉ ra frame lặp lại trong stack trace dài.

**Tự kiểm trong code AI viết:**

- [ ] Hàm gọi `sort`, `add`, `remove`, `set` hay gán `arr[i]` trên tham số thì tên phải nói "in place".
- [ ] Có test gọi hàm rồi khẳng định input của caller vẫn y nguyên.
- [ ] Input `List.of(...)` không làm hàm ném `UnsupportedOperationException`.
- [ ] Gán lại tham số (`list = new ...`) không bị dùng như cách "trả kết quả" cho caller.
- [ ] Mỗi vòng `while` có lệnh làm điều kiện thay đổi ở **mọi** nhánh, kể cả nhánh `continue`.
- [ ] Đệ quy có giới hạn độ sâu theo dữ liệu thật, và có chống vòng (tập `visited`) nếu dữ liệu là đồ thị.
- [ ] Không có vòng lồng nhau trên dữ liệu tới 10⁵ phần tử.

**Prompt mẫu:**

```text
Hàm dưới đây nhận List<Order> từ controller và trả báo cáo.
1. Liệt kê mọi chỗ hàm sửa object mà caller truyền vào (sort, add, remove, set, gán field).
2. Với từng chỗ, nói caller có thấy thay đổi không và vì sao (Java pass-by-value).
3. Có vòng lặp nào có thể không dừng, hoặc đệ quy nào có độ sâu tăng theo input không?
4. Viết test JUnit: gọi hàm với List.of(...) và với ArrayList, khẳng định input không đổi.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm side effect AI giấu, chọn giữa đệ quy và vòng lặp, đọc một job treo.

### Bài 1: Duyệt hàm `topThree` AI viết

AI sinh hàm dưới đây kèm mô tả "hàm thuần, không đổi danh sách đầu vào". Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
static List<Integer> topThree(List<Integer> scores) {
    Collections.sort(scores, Collections.reverseOrder());
    return scores.subList(0, Math.min(3, scores.size()));
}
```

::::deep[Lời giải Bài 1: sort tại chỗ và subList là một view]
Ba lỗi, một gốc: hàm làm việc trên chính object caller truyền vào.

- `Collections.sort` sắp **list của caller**: `[5, 9, 1, 7]` thành `[9, 7, 5, 1]` sau lời gọi.
- `subList` không phải bản sao mà là một view trên list gốc: caller `add` thêm phần tử rồi đọc kết quả thì ném `ConcurrentModificationException`.
- Caller truyền `List.of(5, 9, 1)` thì `sort` ném `UnsupportedOperationException`.

Test chứng minh: tạo `new ArrayList<>(List.of(5, 9, 1, 7))`, gọi hàm, `assertEquals(List.of(5, 9, 1, 7), scores)`; thêm một test với `List.of(...)`.

```java
static List<Integer> topThree(List<Integer> scores) {
    return scores.stream().sorted(Comparator.reverseOrder()).limit(3).toList();
}
// [5, 9, 1, 7] -> [9, 7, 5], input vẫn [5, 9, 1, 7]
```

Mình đã chạy cả bản lỗi lẫn bản sửa trên JDK 21: bản lỗi ra `[9, 7, 5, 1] [9, 7, 5]`, rồi `ConcurrentModificationException` và `UnsupportedOperationException` đúng như trên.
::::

### Bài 2: Chọn giữa đệ quy và vòng lặp

Bảng `category(id, parent_id)` nhập từ file đối tác có chuỗi cha-con dài tới 40.000 cấp, đôi khi có dòng trỏ về chính nó. Cần `depth(id)`. AI đưa hai phương án: **đệ quy** `1 + depth(parent)` và **vòng lặp** đi ngược `parent_id` với tập `visited`. Chọn, giải thích, và nói khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **vòng lặp có `visited`**. Độ sâu tăng theo dữ liệu (40.000 cấp), còn stack mỗi thread có kích thước cố định (1–2 MB mặc định) và Java không tối ưu tail-call, nên đệ quy dễ tràn stack. Chạy thử trên JDK 21 với 40.000 cấp, bản đệ quy ném `StackOverflowError`, bản vòng lặp trả 39999. Dòng trỏ về chính nó làm đệ quy chạy vô hạn tới khi tràn stack; vòng lặp có `visited` phát hiện vòng và ném lỗi rõ nghĩa.

```java
static int depth(Map<Integer, Integer> parentOf, int id) {
    Set<Integer> visited = new HashSet<>();
    int d = 0;
    for (Integer cur = parentOf.get(id); cur != null; cur = parentOf.get(cur)) {
        if (!visited.add(cur)) throw new IllegalStateException("Vòng cha-con tại " + cur);
        d++;
    }
    return d;
}
```

Lựa chọn đổi khi: cây do bạn kiểm soát và độ sâu có giới hạn nhỏ (menu 3 cấp, cây cân bằng ~log n), lúc đó đệ quy ngắn và rõ hơn. Nếu dữ liệu ở database, cân nhắc `WITH RECURSIVE` có giới hạn độ sâu, hoặc lưu sẵn `depth` khi ghi. Tăng `-Xss` chỉ đẩy vấn đề đi xa hơn.
::::

### Bài 3: Đọc sự cố: job import không bao giờ xong

Job import CSV chạy 40 phút (bình thường 2 phút), một nhân CPU 100%, log dừng ở "processed 1200 rows". Ba thread dump cách nhau 10 giây đều thấy `import-1` `RUNNABLE` tại `ImportJob.java:58`:

```java
int i = 0;
while (i < rows.size()) {
    String row = rows.get(i);
    if (row.isBlank()) continue;   // dòng 58
    save(parse(row));
    i++;
}
```

Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** dòng 1201 của file rỗng. `continue` trong `while` nhảy thẳng về điều kiện, bỏ qua `i++`, nên vòng lặp quay mãi trên cùng một dòng: CPU một nhân 100%, không log thêm, thread dump luôn `RUNNABLE` ở cùng một dòng. Đây là dấu hiệu của vòng lặp bận, không phải chờ I/O (khi đó thread sẽ ở `WAITING` hoặc đứng trong code socket).

**15 phút:** dừng job, xoá dòng rỗng trong file đầu vào rồi chạy lại, vì code hiện tại chỉ hỏng khi gặp dòng rỗng.

**Sửa gốc:** dùng `for` để lệnh tăng biến luôn chạy, hoặc lọc trước:

```java
for (String row : rows) {
    if (row.isBlank()) continue;   // for-each luôn sang phần tử kế tiếp
    save(parse(row));
}
```

Thêm test với file có dòng rỗng ở giữa và ở cuối, và đặt timeout cho job để lần sau báo động sớm.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao `swapFirstTwo` đổi được mảng của caller còn `reassign` thì không.
- [ ] Vẽ được call stack khi `main` gọi `total` gọi `tax`; biết đệ quy quá sâu gây `StackOverflowError`.
- [ ] Chọn được giữa đệ quy và vòng lặp dựa trên độ sâu tối đa của dữ liệu.
- [ ] Nhận ra vòng lặp vô hạn do `continue` trong `while` từ thread dump.
- [ ] Hai vòng lồng nhau thường O(n²); đừng lồng quá 3 tầng. BCNN viết `a / gcd * b`, không viết `a * b / gcd`.
- [ ] Khi duyệt code AI viết, tìm mọi chỗ sửa tham số đầu vào và đòi test chứng minh input không đổi.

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
