---
title: "Java cơ bản (phần 2): vòng lặp, hàm, mảng và đọc ghi file"
description: "Vòng lặp, call stack, phạm vi biến, pass-by-value, mảng một và nhiều chiều, Scanner, PrintWriter và cách đọc ghi file kiểu Java hiện đại."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [loops, call-stack, pass-by-value, arrays, file-io, serialization]
---

[Phần 1](/posts/java-co-ban) đã nói về biến, toán tử và rẽ nhánh. Phần này giải quyết hai vấn đề tiếp theo của mọi chương trình: **làm một việc nhiều lần** (vòng lặp, hàm) và **làm việc với nhiều dữ liệu cùng lúc** (mảng, file). Đây cũng là nền cho bài [cấu trúc dữ liệu](/posts/cau-truc-du-lieu) và [thuật toán](/posts/thuat-toan-co-ban).

## 1. Vòng lặp

Khi một hoặc vài câu lệnh cần chạy lặp lại, ta không copy-paste mà bọc chúng trong vòng lặp. Cách viết một vòng lặp bất kỳ:

1. Xác định các lệnh cần lặp.
2. Bọc chúng trong một vòng lặp.
3. Viết điều kiện dừng và lệnh cập nhật biến điều khiển, để vòng lặp chắc chắn sẽ kết thúc.

### while và do-while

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

`do-while` hợp với kiểu "hỏi người dùng cho tới khi nhập hợp lệ". Bug vòng lặp thường nằm ở hai chỗ: **điều kiện sai** (dùng `<=` thay vì `<`, gây lỗi lệch một đơn vị) hoặc **thân vòng lặp không làm điều kiện thay đổi** (lặp vô hạn). Thân vòng lặp được phép rỗng, ví dụ `while (!ready()) ;`, nhưng kiểu chờ bận như vậy ngốn CPU.

### for và for-each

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
Dùng `for` khi biết trước số lần lặp hoặc cần chỉ số. Dùng `for-each` khi chỉ cần đọc lần lượt từng phần tử. Với `List`, for-each chạy bằng `Iterator`, và xoá phần tử ngay trong vòng lặp sẽ ném `ConcurrentModificationException`. Khi đó dùng `list.removeIf(...)`.
:::

### Vòng lặp lồng nhau

```java
for (int i = 1; i <= 9; i++) {
    for (int j = 1; j <= i; j++) {
        System.out.printf("%d×%d=%-3d", j, i, i * j);
    }
    System.out.println();
}
```

Lệnh in bên trong chạy `1 + 2 + … + 9 = 45` lần, tức n(n+1)/2. Đây là cách đếm số phép tính để ước lượng độ phức tạp: hai vòng lồng nhau thường là O(n²). Với n = 10⁵, O(n²) là 10¹⁰ phép tính, không chạy kịp. Lời khuyên của khoá là đừng lồng quá 3 tầng; vượt mức đó thì nên tách hàm hoặc đổi thuật toán (dùng `HashMap`, sắp xếp...).

### break, continue và nhãn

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

:::pitfall[`continue` trong `while` có thể bỏ qua lệnh tăng biến và lặp vô hạn]{level=junior}
Sau `continue`, vòng `while`/`do-while` nhảy thẳng tới chỗ kiểm tra điều kiện, còn vòng `for` chạy lệnh cập nhật (`i++`) trước rồi mới kiểm tra. Vì vậy dùng `continue` trong `while` mà đặt lệnh tăng biến ở cuối thân vòng lặp sẽ bị lặp vô hạn:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // BUG: i không bao giờ tăng nữa
    i++;
}
```
:::

## 2. Hàm (method)

Code dài ra thì khó đọc và khó kiểm soát. Ta gom một đoạn code làm **một việc** thành một hàm để dùng lại được, dễ đọc và dễ test.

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

Trong Java, "function" thực chất luôn là **method** vì nó phải nằm trong class. Method `static` gọi qua tên class; method thường gọi qua một object (xem bài [OOP](/posts/lap-trinh-huong-doi-tuong)). **Signature** của method gồm tên và danh sách kiểu tham số. Kiểu trả về không thuộc signature, nên không thể overload hai hàm chỉ khác nhau ở kiểu trả về.

### Call stack và stack frame

Mỗi lần gọi hàm, JVM đẩy một **stack frame** lên stack của thread hiện tại. Frame chứa tham số, biến cục bộ và địa chỉ để quay về. Hàm chạy xong thì frame bị lấy ra. Giống chồng đĩa: đĩa đặt vào sau cùng được lấy ra trước tiên (LIFO).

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

Hệ quả thực tế:

- Mỗi thread có stack riêng (mặc định khoảng 512 KB – 1 MB, chỉnh bằng `-Xss`). Đệ quy quá sâu sẽ ném `StackOverflowError`.
- Biến cục bộ nằm trên stack nên mỗi thread có bản riêng, không cần đồng bộ. Object thì nằm trên heap và có thể bị nhiều thread dùng chung.
- Khi đọc stack trace của một exception, dòng trên cùng là frame được đẩy vào sau cùng.
- Từ Java 21, virtual thread lưu stack của nó trên heap, nhờ vậy tạo được hàng triệu thread. Mô hình frame thì vẫn như trên.

### Phạm vi của biến (scope)

- **Biến cục bộ** chỉ sống trong hàm (hoặc khối `{}`) khai báo ra nó. Hàm khác không nhìn thấy được.
- **Tham số** thực chất cũng là biến cục bộ, được gán giá trị lúc gọi hàm.
- Biến khai báo trong `for (int i...)` hoặc trong thân vòng lặp chỉ sống trong vòng lặp đó. Hai vòng lặp tách rời nhau đều có thể dùng tên `i`.
- Java **không cho đặt trùng tên** biến cục bộ đang còn trong phạm vi: không thể khai báo `i` trong vòng lặp nếu bên ngoài, *ở phía trên*, đã có biến cục bộ `i`. Nhưng một biến tên `i` khai báo *sau* vòng lặp thì hợp lệ, vì lúc đó biến `i` của vòng lặp đã hết phạm vi.

```java
static void demo() {
    for (int i = 0; i < 3; i++) { }
    for (int i = 0; i < 3; i++) { }   // OK: phạm vi tách rời
    int i = 10;                       // OK: biến i của hai vòng lặp đã hết phạm vi
    // for (int i = 0; ...) { }       // LỖI: i đã tồn tại trong phạm vi này
}
```

Biến cục bộ được lambda hoặc anonymous class dùng phải là *effectively final*, tức là gán đúng một lần.

### Java luôn truyền tham trị (pass-by-value)

:::pitfall[Java luôn truyền tham trị, kể cả với object]{level=junior}
Đây là chỗ slide trình bày dễ gây hiểu nhầm, nên mình nói lại cho chính xác. Java **chỉ có pass-by-value**. Với kiểu nguyên thuỷ, giá trị được sao chép là con số. Với kiểu tham chiếu (mảng, object), giá trị được sao chép là **địa chỉ**. Vì vậy:

```java
static void swap(int a, int b) { int t = a; a = b; b = t; }       // chỉ đổi bản sao
static void swapFirstTwo(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; } // sửa object chung
static void reassign(int[] arr) { arr = new int[]{0, 0}; }         // chỉ đổi bản sao của địa chỉ

int x = 1, y = 2;
swap(x, y);              // x = 1, y = 2: không đổi

int[] data = {10, 20};
swapFirstTwo(data);      // data = [20, 10]: đổi được, vì hai biến cùng trỏ vào một mảng
reassign(data);          // data vẫn là [20, 10]
```
:::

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

:::tradeoff[Sửa tham số đầu vào vs trả về giá trị mới]{level=mid}
Nếu là pass-by-reference thật thì một hàm gán lại tham số (`arr = new int[]{0, 0}`) phải làm biến `data` của caller trỏ sang mảng mới. Thực tế không phải vậy, và đó là bằng chứng Java chỉ truyền tham trị. Trong thiết kế API, hàm âm thầm sửa mảng hoặc list mà caller truyền vào là một *side effect* rất dễ gây bug. Nên trả về object mới, hoặc ghi rõ trong tên hàm (`sortInPlace`).
:::

## 3. Mảng

Bài toán: đọc 100 số rồi tính tổng. Khai báo 100 biến `number0 … number99` là không khả thi. **Mảng** là cấu trúc dữ liệu có **kích thước cố định**, chứa các phần tử **cùng kiểu**, nằm **liên tiếp** trong bộ nhớ và được truy cập qua chỉ số bắt đầu từ 0.

### Mảng một chiều

```java
double[] scores;                 // khai báo (cách nên dùng)
double scores2[];                // cũng hợp lệ (kiểu C), nhưng không nên dùng
scores = new double[5];          // cấp phát 5 phần tử, tất cả bằng 0.0

int[] ids = new int[3];          // khai báo + cấp phát
ids[0] = 7;                      // gán theo chỉ số, 0 <= index < length
int[] primes = {2, 3, 5, 7};     // khai báo + gán giá trị luôn

for (int i = 0; i < ids.length; i++) ids[i] = i * 10;   // gán bằng vòng lặp
for (int id : ids) System.out.println(id);              // đọc
```

- Giá trị mặc định khi cấp phát: `0` cho các kiểu số, `false` cho `boolean`, `'\u0000'` cho `char`, `null` cho kiểu tham chiếu.
- `length` là **field**, không phải method (khác với `String.length()` và `List.size()`).
- Truy cập ngoài khoảng `[0, length)` ném `ArrayIndexOutOfBoundsException`. JVM luôn kiểm tra biên, nên Java không có lỗi tràn bộ đệm kiểu C.
- Kích thước cố định sau khi tạo. Cần mảng co giãn được thì dùng `ArrayList`. Bên trong nó cũng là một mảng; khi đầy thì tạo mảng mới lớn hơn khoảng 1,5 lần rồi copy dữ liệu sang.
- Slide có ví dụ "gán giá trị từ 0 … 5 cho mảng 5 phần tử". Thực ra mảng 5 phần tử chỉ chứa được 0 … 4.

:::til[Truy cập mảng là O(1) và thân thiện với CPU cache]{level=junior}
**Vì sao truy cập mảng là O(1)?** Địa chỉ của phần tử `i` = địa chỉ đầu mảng + `i × kích thước phần tử`. CPU tính ra ngay được. Các phần tử nằm liền nhau còn giúp tận dụng **CPU cache**: duyệt `int[]` nhanh hơn nhiều so với duyệt `LinkedList<Integer>` dù cả hai đều O(n).
:::

### Mảng và hàm

```java
static int[] range(int n) {            // trả về một mảng
    int[] result = new int[n];
    for (int i = 0; i < n; i++) result[i] = i;
    return result;
}

static void print(int[] array) {       // nhận một mảng
    for (int i = 0; i < array.length; i++) {
        System.out.printf("a[%d] = %d%n", i, array[i]);
    }
}
```

Hàm nhận mảng và sửa phần tử thì caller sẽ thấy thay đổi (lý do ở phần pass-by-value phía trên). Hai bản slide diễn đạt chỗ này khác nhau ("bị thay đổi" và "được giữ nguyên"), nhưng cùng một ý: thay đổi bên trong hàm **vẫn còn** sau khi hàm kết thúc. Một số công cụ hay dùng:

```java
int[] copy = Arrays.copyOf(src, src.length);   // sao chép nông
Arrays.sort(copy);                             // primitive: dual-pivot quicksort; object: TimSort (ổn định)
int pos = Arrays.binarySearch(copy, 42);       // mảng phải đã sắp xếp
System.out.println(Arrays.toString(copy));     // in mảng; in thẳng sẽ ra dạng "[I@1b6d3586"
Arrays.equals(a, b);                           // so sánh nội dung; a == b chỉ so sánh địa chỉ
```

### Mảng hai chiều và mảng răng cưa

Mảng 2D dùng cho dữ liệu dạng bảng: ma trận, bàn cờ, bảng khoảng cách giữa các thành phố. Trong Java, mảng 2D thực ra là **mảng của các mảng**: mỗi hàng là một object mảng riêng.

```java
int[][] matrix = new int[2][3];          // 2 hàng, 3 cột
matrix[1][2] = 9;
int[][] grid = {{1, 2}, {3, 4}, {5, 6}};

for (int r = 0; r < grid.length; r++) {
    for (int c = 0; c < grid[r].length; c++) {   // dùng grid[r].length, đừng giả định mọi hàng dài bằng nhau
        System.out.print(grid[r][c] + " ");
    }
    System.out.println();
}
```

Vì mỗi hàng là một mảng riêng nên các hàng có thể dài khác nhau. Đó là **mảng răng cưa** (jagged array):

```java
int[][] triangle = new int[4][];        // mới có 4 hàng, chưa có cột
for (int r = 0; r < triangle.length; r++) {
    triangle[r] = new int[r + 1];       // hàng r có r+1 phần tử
}
```

```mermaid
flowchart LR
  T[triangle] --> R0[hàng 0: 1 ô]
  T --> R1[hàng 1: 2 ô]
  T --> R2[hàng 2: 3 ô]
  T --> R3[hàng 3: 4 ô]
```

Lưu ý hiệu năng: duyệt theo hàng (`[r][c]` với `c` chạy ở vòng trong) nhanh hơn duyệt theo cột, vì các phần tử trong một hàng nằm liền nhau. In nhanh mảng 2D thì dùng `Arrays.deepToString(grid)`.

### Mảng nhiều chiều

Tổng quát lên: mảng n chiều có n cặp `[]`, ví dụ `int[][][] cube = new int[2][3][4];`. Cú pháp trong slide viết `new [size1]...[sizeN]` là thiếu tên kiểu; đúng ra phải là `new int[size1]...[sizeN]`.

:::pitfall[Điểm 3D cần mảng một chiều dài 3, không phải mảng 3 chiều]{level=junior}
Slide còn lấy ví dụ "lưu toạ độ một điểm trong không gian Oxyz thì dùng mảng 3 chiều". Ví dụ này **chưa đúng**: một điểm có 3 toạ độ chỉ cần mảng **một chiều** dài 3 (`double[] p = {x, y, z}`), hoặc tốt hơn là `record Point(double x, double y, double z)`. Mảng 3 chiều dùng cho dữ liệu dạng khối, ví dụ nhiệt độ tại từng ô `[x][y][z]` của một không gian lưới, hay ảnh RGB `[height][width][3]`.
:::

## 4. Đọc và ghi dữ liệu dạng text

### Ghi ra console

| Method | Tác dụng |
| --- | --- |
| `System.out.print(x)` | in, không xuống dòng |
| `System.out.println(x)` | in rồi xuống dòng |
| `System.out.printf(format, args...)` | in theo định dạng |

```java
System.out.printf("%-10s|%8.2f|%05d%n", "Cà phê", 35.5, 42);
// Cà phê    |   35.50|00042
```

Các định dạng hay dùng: `%d` số nguyên, `%f` / `%.2f` số thực, `%s` chuỗi, `%b` boolean, `%c` ký tự, `%n` xuống dòng theo hệ điều hành (nên dùng thay cho `\n`), `%-10s` căn trái trong 10 ô, `%,d` có dấu phân cách hàng nghìn. `String.format` và `"...".formatted(...)` dùng cùng cú pháp nhưng trả về chuỗi thay vì in ra.

Ở backend, đừng dùng `System.out` để ghi log. Hãy dùng logger (SLF4J + Logback): có log level, có thể ghi log bất đồng bộ, có định dạng JSON, gắn được trace id.

### Đọc từ console bằng Scanner

```java
Scanner in = new Scanner(System.in);
String word = in.next();          // một "từ", dừng ở khoảng trắng
int age = in.nextInt();           // tương tự: nextByte, nextShort, nextLong, nextFloat, nextDouble, nextBoolean
String line = in.nextLine();      // cả một dòng, tới ký tự xuống dòng
```

:::pitfall[`nextLine()` ngay sau `nextInt()` trả về chuỗi rỗng]{level=junior}
**Bẫy `nextInt()` rồi `nextLine()`:** người dùng gõ `25⏎`. `nextInt()` đọc `25` nhưng **để lại ký tự `⏎`** trong bộ đệm. Lệnh `nextLine()` ngay sau đó gặp `⏎` liền, nên trả về chuỗi rỗng, trông như "bị bỏ qua". Có hai cách sửa:

```java
// Cách 1: đọc bỏ phần còn lại của dòng
int age = in.nextInt();
in.nextLine();                          // nuốt ký tự xuống dòng còn sót
String name = in.nextLine();

// Cách 2 (mình hay dùng): luôn đọc cả dòng rồi tự parse
int age2 = Integer.parseInt(in.nextLine().trim());
```
:::

:::tradeoff[`Scanner` vs `BufferedReader` khi đọc input]{level=mid}
Luôn đọc cả dòng rồi tự parse (`Integer.parseInt(in.nextLine().trim())`) nhất quán hơn việc trộn `nextInt()` với `nextLine()`, và kiểm soát lỗi dễ hơn: bắt `NumberFormatException` ngay tại chỗ parse. Với input rất lớn (bài thi lập trình, file vài trăm MB) thì `Scanner` chậm vì dùng regex; nên dùng `BufferedReader` và tự tách chuỗi.
:::

### Đọc file

```java
import java.io.File;
import java.io.FileNotFoundException;
import java.util.Scanner;

try (Scanner sc = new Scanner(new File("data.txt"))) {   // slide thiếu từ khoá new trước File
    while (sc.hasNext()) {          // còn token để đọc không
        System.out.println(sc.next());
    }
} catch (FileNotFoundException e) {
    System.err.println("Không tìm thấy file: " + e.getMessage());
}
```

### Ghi file

```java
import java.io.PrintWriter;

try (PrintWriter out = new PrintWriter("report.txt")) {
    out.println("Báo cáo");
    out.print("Tổng: ");
    out.printf("%d%n", 123);
}   // try-with-resources tự gọi close(), kể cả khi có exception
```

:::pitfall[`PrintWriter` không ném lỗi khi ghi thất bại]{level=mid}
`PrintWriter` có các method `print`, `println`, `printf` giống `System.out`. Có ba chi tiết production mà slide chưa nhắc tới:

1. **Phải đóng tài nguyên.** Không gọi `close()` thì có thể mất dữ liệu còn trong bộ đệm và rò rỉ file descriptor. Luôn dùng try-with-resources.
2. **`PrintWriter` nuốt lỗi:** nó không ném `IOException` khi ghi lỗi, chỉ bật một cờ mà bạn phải tự kiểm tra bằng `checkError()`. Với dữ liệu quan trọng, nên dùng `Files.newBufferedWriter` vì lỗi sẽ được ném ra.
3. **Bảng mã:** nên chỉ rõ `StandardCharsets.UTF_8`. Từ Java 18, UTF-8 đã là mặc định (JEP 400), nhưng code chạy trên JDK cũ vẫn phụ thuộc vào cấu hình hệ điều hành.
:::

:::tradeoff[`Files.readAllLines` vs `Files.lines`]{level=mid}
Cách viết NIO.2 (`java.nio.file`) hiện đại và gọn hơn:

```java
Path path = Path.of("data.txt");
List<String> lines = Files.readAllLines(path);           // file nhỏ: đọc hết vào bộ nhớ
try (Stream<String> stream = Files.lines(path)) {        // file lớn: đọc lười từng dòng
    long errors = stream.filter(l -> l.contains("ERROR")).count();
}
Files.writeString(Path.of("out.txt"), "xin chào\n");     // ghi nhanh một chuỗi
```
:::

## 5. Java I/O sâu hơn: byte stream, buffer và serialization

Phần 4 chỉ đọc ghi text. Phần này nhìn vào cả hệ thống class `java.io` bên dưới, để hiểu vì sao cùng là "đọc file" mà có tới năm, sáu cách viết, và chọn cách nào trong code thật.

### 5.1. Byte stream và character stream

Ổ đĩa và mạng chỉ biết **byte**. **Ký tự** chỉ xuất hiện khi giải mã byte theo một bảng mã (charset) như UTF-8. Java tách hai tầng này thành hai họ class:

| | Byte stream | Character stream |
| --- | --- | --- |
| Lớp gốc | `InputStream` / `OutputStream` | `Reader` / `Writer` |
| Đơn vị | `byte` (`read()` trả về 0–255, hết dữ liệu thì -1) | `char` UTF-16 (`read()` trả về mã ký tự, hết thì -1) |
| Dùng cho | Ảnh, audio, video, zip, PDF, dữ liệu nhị phân bất kỳ | Text: `.txt`, `.csv`, `.json`, `.html` |
| Làm việc với file | `FileInputStream`, `FileOutputStream` | `FileReader`, `FileWriter` |
| Có buffer | `BufferedInputStream`, `BufferedOutputStream` | `BufferedReader` (`readLine`), `BufferedWriter` (`newLine`) |
| Cầu nối | | `InputStreamReader` (byte → char), `OutputStreamWriter` (char → byte) |

Các class này được ghép bằng cách **bọc lồng nhau**, đúng mẫu **Decorator**: mỗi lớp bọc thêm một khả năng (buffer, giải mã charset, định dạng) mà vẫn giữ cùng kiểu `InputStream`/`Reader`.

```mermaid
flowchart LR
  F["FileInputStream<br/>đọc byte từ file"] --> R["InputStreamReader<br/>giải mã byte → char theo UTF-8"]
  R --> B["BufferedReader<br/>gom thành khối, có readLine()"]
  B --> P["Code của bạn"]
```

```java
// Đọc text từ một InputStream bất kỳ (file, socket, HTTP body), chỉ rõ charset
try (BufferedReader reader = new BufferedReader(
        new InputStreamReader(new FileInputStream("vi.txt"), StandardCharsets.UTF_8))) {
    String line;
    while ((line = reader.readLine()) != null) {
        System.out.println(line);
    }
}
```

Cầu nối `InputStreamReader` là nơi charset được áp dụng. Giải mã một file UTF-8 bằng ISO-8859-1 thì `"Xin chào Việt Nam"` thành `"Xin chÃ o Viá»t Nam"`: không có exception, chỉ có dữ liệu hỏng. `FileReader`/`FileWriter` trước Java 11 không nhận tham số charset và luôn dùng bảng mã mặc định của máy; từ Java 11 đã có constructor nhận `Charset`. Đóng lớp ngoài cùng là đủ, nó sẽ đóng các lớp bên trong.

### 5.2. Buffer: vì sao đọc từng byte lại chậm

Mỗi lần `FileInputStream.read()` đọc **một byte** là một lần gọi xuống hệ điều hành (system call), phải chuyển từ user mode sang kernel mode. Một file 20 MB là khoảng 20 triệu system call cho việc đọc và 20 triệu nữa cho việc ghi. Buffer giải quyết việc đó: `BufferedInputStream` đọc một khối 8 KB vào bộ nhớ, các lần `read()` sau lấy từ mảng trong RAM, chỉ khi hết khối mới gọi xuống OS. Phía ghi cũng vậy: `BufferedOutputStream` gom đầy 8 KB (hoặc tới khi `flush()`/`close()`) rồi ghi một lần.

:::tradeoff[Copy file: từng byte, có buffer, `transferTo` hay `Files.copy`]{level=mid}
Mình đo copy một file 20 MB trên JDK 21 (máy mình, chỉ để so thứ bậc):

| Cách | Thời gian |
| --- | --- |
| `FileInputStream.read()` từng byte, không buffer | ~37 giây |
| Bọc `BufferedInputStream`/`BufferedOutputStream`, vẫn đọc từng byte | ~150 ms |
| Tự đọc theo mảng `byte[8192]` | ~15 ms |
| `in.transferTo(out)` (Java 9) | ~10 ms |
| `Files.copy(src, dst)` | ~4 ms |

- Đọc từng byte không buffer chỉ có giá trị minh hoạ, đừng dùng trong code thật.
- Có buffer nhưng vẫn gọi `read()` từng byte thì nhanh hơn rất nhiều, nhưng vẫn tốn một lời gọi method cho mỗi byte.
- Copy giữa hai stream (ví dụ từ HTTP request vào file): `in.transferTo(out)`.
- Copy file sang file: `Files.copy`. JDK và hệ điều hành có thể dùng cơ chế copy trong kernel, không đưa dữ liệu qua heap Java.
:::

### 5.3. try-with-resources ở mọi nơi

Mọi stream, reader, writer, `Files.lines`, `Files.list`, `Files.walk`, connection, `Scanner` trên file đều giữ một tài nguyên của hệ điều hành (file descriptor, socket). Quy tắc: **mở ở đâu thì đóng ở đó, bằng try-with-resources**.

```java
try (InputStream in = new BufferedInputStream(new FileInputStream("in.mp3"));
     OutputStream out = new BufferedOutputStream(new FileOutputStream("copy.mp3"))) {
    in.transferTo(out);
}   // đóng theo thứ tự ngược: out trước, rồi in; out được flush khi đóng
```

- Nhiều tài nguyên thì khai báo cách nhau bằng `;` và chúng được đóng **ngược thứ tự mở**.
- Nếu thân `try` ném lỗi rồi `close()` cũng ném lỗi, lỗi của `close()` được gắn vào lỗi chính dưới dạng *suppressed* (`e.getSuppressed()`), lỗi gốc không bị mất. Viết `finally { in.close(); }` kiểu cũ thì lỗi trong `finally` sẽ đè mất lỗi gốc.
- Từ Java 9 có thể đưa một biến effectively final đã có sẵn vào: `try (in) { ... }`.
- `Stream<String>` từ `Files.lines` cũng phải đóng. Chỉ `Files.readAllLines`, `readString`, `readAllBytes` là tự đóng vì đọc hết một lần.

:::pitfall[`InputStream.available()` không phải kích thước file]{level=junior}
`available()` trả về **ước lượng** số byte đọc được ngay mà **không phải chờ** (không bị block), không phải tổng kích thước của dữ liệu.

- Với `FileInputStream` trên file cục bộ, nó thường trùng với số byte còn lại, nên code sai vẫn "chạy đúng" trên máy dev.
- Nó trả về `int`, nên file lớn hơn 2 GB thì bị chặn ở `Integer.MAX_VALUE`. Sau khi đã đọc một phần thì nó chỉ còn là phần còn lại.
- Với socket, `System.in`, stream nén, HTTP body thì thường là 0 hoặc chỉ là phần đã về trong buffer.

Cần kích thước file thì dùng `Files.size(path)`. Cần đọc hết stream thì dùng `in.readAllBytes()` (Java 9) hoặc `transferTo`, đừng cấp phát `new byte[in.available()]`.
:::

### 5.4. `java.nio.file.Files`: lựa chọn mặc định hiện đại

`java.io.File` là API từ Java 1.0: nhiều method trả về `false` thay vì cho biết lý do lỗi (`file.delete()` thất bại mà không biết vì sao). NIO.2 (Java 7, `Path` + `Files`) ném exception có thông tin rõ ràng (`NoSuchFileException`, `AccessDeniedException`), mặc định dùng UTF-8, và có sẵn hầu hết thao tác thường gặp:

```java
Path in = Path.of("data", "students.csv");

String all = Files.readString(in);                         // file nhỏ, mặc định UTF-8
byte[] bytes = Files.readAllBytes(Path.of("logo.png"));    // file nhị phân nhỏ
long size = Files.size(in);                                // kích thước thật
boolean exists = Files.exists(in);

try (BufferedReader r = Files.newBufferedReader(in);       // file lớn: đọc theo dòng, có buffer
     BufferedWriter w = Files.newBufferedWriter(Path.of("report.txt"))) {
    String line;
    while ((line = r.readLine()) != null) {
        w.write(line.toUpperCase());
        w.newLine();
    }
}

Files.copy(src, dst, StandardCopyOption.REPLACE_EXISTING);
Files.createDirectories(Path.of("out", "2026", "11"));     // tạo cả cây thư mục
try (Stream<Path> files = Files.walk(Path.of("logs"))) {   // duyệt cây thư mục, phải đóng
    files.filter(p -> p.toString().endsWith(".log")).forEach(System.out::println);
}
```

Mẫu ghi file an toàn khi có tiến trình khác đang đọc: ghi ra file tạm trong **cùng thư mục**, rồi đổi tên một lần bằng `ATOMIC_MOVE`. Người đọc chỉ thấy file cũ hoặc file mới đầy đủ, không bao giờ thấy file ghi dở.

```java
Path target = Path.of("report.txt");
Path tmp = Files.createTempFile(target.toAbsolutePath().getParent(), "report", ".tmp");
Files.writeString(tmp, content);
Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
```

Khi nào vẫn dùng `InputStream`/`Reader` trực tiếp? Khi dữ liệu không đến từ file: HTTP body, socket, resource trong jar (`getResourceAsStream`), dữ liệu giải nén. `Files` cũng trả về chúng khi cần: `Files.newInputStream`, `Files.newBufferedReader`.

### 5.5. Serialization

**Serialization** là biến một object thành dãy byte (để ghi file, gửi qua mạng, đưa vào cache); **deserialization** là dựng lại object từ dãy byte đó. Cơ chế có sẵn của Java dùng `ObjectOutputStream`/`ObjectInputStream`:

```java
class User implements Serializable {
    private static final long serialVersionUID = 1L;
    private String name;
    private transient String password;     // không được ghi ra
    private transient int loginCount = 5;  // đọc lại sẽ là 0, không phải 5
}

try (var out = new ObjectOutputStream(Files.newOutputStream(Path.of("user.bin")))) {
    out.writeObject(user);
}
try (var in = new ObjectInputStream(Files.newInputStream(Path.of("user.bin")))) {
    User u = (User) in.readObject();       // password = null, loginCount = 0
}
```

- `Serializable` là **marker interface**: không có method nào, chỉ đánh dấu "class này cho phép serialize". Mọi field không `transient` cũng phải serializable, nếu không sẽ có `NotSerializableException` lúc chạy.
- `transient` loại field khỏi dữ liệu ghi ra (mật khẩu, cache, connection). Khi đọc lại, field đó mang giá trị mặc định (`null`/`0`/`false`), **không chạy** initializer của field hay constructor của class.
- `serialVersionUID` là "số phiên bản" của class. Lúc đọc, JVM so số trong dữ liệu với số trong class hiện tại; khác nhau thì ném `InvalidClassException`. Không khai báo thì JVM tự tính từ cấu trúc class, nên thêm một method hay field cũng có thể làm file cũ không đọc được nữa. Hãy khai báo tường minh. Giá trị nào cũng được (`1L` là phổ biến), các class khác nhau trùng số cũng không sao; chỉ đổi số khi cố ý muốn phá tương thích.
- IDE cảnh báo thiếu `serialVersionUID` trên custom exception vì `Throwable` implement `Serializable`, nên mọi exception đều serializable.
- Ngày nay bạn hiếm khi tự gọi `ObjectOutputStream`. Bạn gặp nó gián tiếp: Spring Session hoặc cache dùng `JdkSerializationRedisSerializer`, RMI, các hệ thống cũ.

:::til[Record được deserialize qua canonical constructor]{level=senior}
Với class thường, deserialization dựng object **không qua constructor** của class đó, nên mọi kiểm tra trong constructor bị bỏ qua: sửa vài byte trong dữ liệu là tạo được `amount = -5` dù constructor cấm số âm.

Record (Java 16) được xử lý khác: JVM đọc giá trị các component từ dữ liệu rồi **gọi canonical constructor**. Compact constructor `record Money(long amount, String currency) { Money { if (amount < 0) throw ... } }` vì vậy vẫn chạy, và dữ liệu bị sửa sẽ ném `InvalidObjectException`. Nếu buộc phải dùng Java serialization, record an toàn hơn class thường.
:::

:::pitfall[Deserialize dữ liệu không tin cậy có thể dẫn tới thực thi mã từ xa]{level=senior}
`ObjectInputStream.readObject()` dựng **bất kỳ class serializable nào có trên classpath** theo đúng tên ghi trong dữ liệu, và chạy các method như `readObject` của chúng trong quá trình đó. Kẻ tấn công ghép các class có sẵn trong thư viện (Commons Collections, Spring...) thành một chuỗi *gadget* để chạy lệnh tuỳ ý; việc ép kiểu `(User)` diễn ra **sau khi** object đã được dựng xong, nên không chặn được gì. Đây là nguồn của nhiều lỗ hổng nghiêm trọng (WebLogic, Jenkins, JBoss khoảng 2015–2016).

- Không bao giờ deserialize dữ liệu từ nguồn không tin cậy (request, cookie, message queue mở) bằng Java serialization.
- Nếu buộc phải dùng: đặt allow-list bằng `ObjectInputFilter` (JEP 290, Java 9), ví dụ `ObjectInputFilter.Config.createFilter("com.myapp.dto.*;java.base/*;!*")`, hoặc filter toàn JVM qua `-Djdk.serialFilter=...`.
:::

:::tradeoff[Java serialization hay JSON/Protobuf]{level=senior}
| | Java serialization | JSON (Jackson) | Protobuf/Avro |
| --- | --- | --- | --- |
| Đọc được bằng mắt | Không | Có | Không |
| Ngôn ngữ khác đọc được | Chỉ Java | Mọi ngôn ngữ | Mọi ngôn ngữ (có schema) |
| Tiến hoá class | Dễ vỡ (`serialVersionUID`, đổi tên package là hỏng) | Linh hoạt: bỏ qua field lạ, có giá trị mặc định | Có quy tắc rõ ràng về field number |
| Bảo mật | Rủi ro cao (gadget chain) | An toàn nếu tắt default typing đa hình | An toàn |
| Kích thước, tốc độ | Lớn, chậm | Trung bình | Nhỏ, nhanh |

Mặc định chọn JSON cho API, cache và message. Chọn Protobuf/Avro khi cần schema chặt, hiệu năng cao hoặc giao tiếp giữa nhiều service (gRPC, Kafka). Với Redis cache trong Spring, cấu hình `GenericJackson2JsonRedisSerializer` (hoặc serializer JSON tương đương) thay cho serializer JDK mặc định. Java serialization chỉ còn hợp lý khi bắt buộc tương thích hệ thống cũ, và luôn đi kèm `ObjectInputFilter`.
:::

## Bài tập

Đề đã được viết lại ngắn gọn. Code đã chạy thử trên JDK 21.

### Vòng lặp và hàm

**1. Nhập số cho tới khi gặp 0 thì dừng, rồi in tổng.**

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

`do-while` hợp ở đây vì luôn phải đọc ít nhất một số. Cộng thêm số 0 cuối cùng không làm thay đổi tổng.

**2. Đố cộng: chương trình sinh ngẫu nhiên hai số, hỏi tổng cho tới khi người dùng trả lời đúng.**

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

**3. In bảng cửu chương**: xem phần vòng lặp lồng nhau ở trên. Câu hỏi kèm theo trong slide là "lệnh in chạy bao nhiêu lần", đáp án 45 lần.

**4. Ước chung lớn nhất của hai số** (ví dụ 16 và 24 thì ra 8). Thuật toán Euclid: `gcd(a, b) = gcd(b, a mod b)`, dừng khi `b = 0`.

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

Độ phức tạp O(log min(a, b)). Cách "thử từng số từ min(a, b) giảm dần" là O(n), chậm hơn hẳn khi số có 9 chữ số.

**5. Chuỗi palindrome** (đọc xuôi và đọc ngược như nhau): `noon` và `et4554te` là true, `ronin` là false.

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--) {
        if (s.charAt(i) != s.charAt(j)) return false;
    }
    return true;
}
```

Kỹ thuật hai con trỏ: O(n) thời gian, O(1) bộ nhớ. Cách `new StringBuilder(s).reverse().toString().equals(s)` ngắn hơn nhưng tốn thêm O(n) bộ nhớ.

**6. In 50 số nguyên tố đầu tiên.** **Slide ghi ví dụ "1, 2, 3, 5…", nhưng 1 không phải số nguyên tố.** Số nguyên tố phải lớn hơn 1 và chỉ có hai ước là 1 và chính nó.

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

Cần mọi số nguyên tố nhỏ hơn N (N lớn) thì dùng **sàng Eratosthenes**, độ phức tạp O(N log log N).

**7. Đổi hệ 16 sang hệ 10.** Duyệt từ trái sang phải, mỗi bước `result = result * 16 + digit` (thuật toán Horner).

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

Thư viện chuẩn có sẵn `Integer.parseInt("1A", 16)`. Tự viết để hiểu thuật toán, còn đi làm thì dùng hàm có sẵn.

### Mảng và file

**8. Tính tổng các phần tử của mảng.** Dùng `long` cho biến tổng để tránh tràn:

```java
static long sum(int[] a) {
    long s = 0;
    for (int x : a) s += x;
    return s;               // hoặc Arrays.stream(a).asLongStream().sum()
}
```

**9. Tìm vị trí của n trong mảng, không có thì trả về -1** (tìm kiếm tuyến tính, O(n)):

```java
static int indexOf(int[] a, int target) {
    for (int i = 0; i < a.length; i++) if (a[i] == target) return i;
    return -1;
}
```

**10. Phần tử lớn nhất của mảng 2D.** Khởi tạo bằng `Integer.MIN_VALUE` chứ không phải 0, vì mảng có thể toàn số âm. Đồng thời phải xử lý trường hợp có hàng rỗng:

```java
static int max2D(int[][] m) {
    int max = Integer.MIN_VALUE;
    boolean any = false;
    for (int[] row : m) for (int x : row) { max = Math.max(max, x); any = true; }
    if (!any) throw new IllegalArgumentException("Ma trận rỗng");
    return max;
}
```

**11. Ghi một mảng 3 chiều ra file text.**

```java
static void write3D(int[][][] cube, Path file) throws IOException {
    try (PrintWriter out = new PrintWriter(Files.newBufferedWriter(file))) {
        for (int layer = 0; layer < cube.length; layer++) {
            out.printf("Layer %d%n", layer);
            for (int[] row : cube[layer]) {
                StringJoiner line = new StringJoiner(" ");
                for (int x : row) line.add(String.valueOf(x));
                out.println(line);
            }
        }
    }
}
```

**12. Đọc mọi số nguyên trong một file, tính tổng, ghi kết quả sang file khác.** File có thể lẫn chữ, nên token nào không phải số thì bỏ qua:

```java
static long sumIntegersInFile(Path in, Path out) throws IOException {
    long total = 0;
    try (Scanner sc = new Scanner(in)) {
        while (sc.hasNext()) {
            if (sc.hasNextLong()) total += sc.nextLong();
            else sc.next();                 // bỏ qua token không phải số
        }
    }
    Files.writeString(out, total + System.lineSeparator());
    return total;
}
```

**13. Mảng đối xứng** (đọc xuôi và ngược như nhau, ví dụ `[1, 2, 3, 2, 1]`), in YES/NO. Vẫn là kỹ thuật hai con trỏ như bài palindrome:

```java
static boolean isSymmetric(int[] a) {
    for (int i = 0, j = a.length - 1; i < j; i++, j--) if (a[i] != a[j]) return false;
    return true;
}
```

:::pitfall[`a * b / gcd(a, b)` có thể tràn số: chia trước rồi mới nhân]{level=mid}
**14. ƯCLN và BCNN của nhiều cặp số** (mỗi số tối đa 9 chữ số; dòng đầu là số bộ test). Cần chú ý BCNN của hai số 9 chữ số có thể tới khoảng 10¹⁸. Kết quả vẫn vừa `long`, nhưng phải **chia trước rồi mới nhân** để giá trị trung gian không bị tràn:

```java
static long lcm(long a, long b) { return a / gcd(a, b) * b; }   // không viết a * b / gcd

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
:::

**15. Tìm số xuất hiện nhiều hơn một lần và có vị trí (lần xuất hiện đầu tiên) nhỏ nhất**; không có thì in `NO`. N tối đa 100 000 nên không được dùng O(n²). Đếm tần suất bằng `HashMap` rồi duyệt lại mảng từ đầu:

```java
static String firstRepeated(int[] a) {
    Map<Integer, Integer> count = new HashMap<>();
    for (int x : a) count.merge(x, 1, Integer::sum);
    for (int x : a) if (count.get(x) > 1) return String.valueOf(x);
    return "NO";
}
// [1, 5, 3, 4, 5, 3] -> 5 (cả 5 và 3 đều lặp, nhưng 5 xuất hiện trước)
```

O(n) thời gian, O(n) bộ nhớ.

**16. Đếm số ước chẵn của N (N ≤ 10⁹, tối đa 100 test).** Duyệt từ 1 tới N là 10⁹ × 100 phép tính, quá chậm. Nhận xét: N lẻ thì không có ước chẵn nào. N chẵn thì mỗi ước chẵn có dạng `2k`, với `k` là một ước của `N/2`. Vậy chỉ cần đếm số ước của `N/2`, mất O(√N):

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

Mình đã đối chiếu kết quả với cách vét cạn cho mọi n < 500.

**17. Tính tích của ma trận A (cỡ N×M) với ma trận chuyển vị của nó.** Kết quả là ma trận N×N, với `C[i][j] = Σₖ A[i][k] · A[j][k]`. Không cần tạo ma trận chuyển vị, vì `Aᵀ[k][j] = A[j][k]`:

```java
static long[][] timesTranspose(int[][] a) {
    int n = a.length, m = a[0].length;
    long[][] c = new long[n][n];
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++) {
            long s = 0;
            for (int k = 0; k < m; k++) s += (long) a[i][k] * a[j][k];
            c[i][j] = s;
        }
    return c;   // [[1,2],[3,4]] -> [[5,11],[11,25]]
}
```

Kết quả luôn là ma trận đối xứng (`C[i][j] == C[j][i]`), nên có thể chỉ tính nửa trên rồi chép sang nửa dưới để giảm một nửa số phép tính.

## Câu hỏi phỏng vấn

### Junior

:::interview[while, do-while và for khác nhau thế nào?]{level=junior}
`while` kiểm tra điều kiện trước, có thể không chạy lần nào. `do-while` chạy trước rồi mới kiểm tra, luôn chạy ít nhất một lần. `for` gom khởi tạo, điều kiện và cập nhật vào một dòng, hợp khi biết trước số lần lặp. `for-each` dùng để duyệt mảng hoặc `Iterable` khi không cần chỉ số.
:::

:::interview[break và continue khác nhau thế nào? Sau continue trong vòng for thì chuyện gì xảy ra?]{level=junior}
`break` thoát hẳn khỏi vòng lặp gần nhất (hoặc vòng có nhãn). `continue` bỏ phần còn lại của lượt hiện tại. Trong `for`, sau `continue` thì lệnh cập nhật (`i++`) chạy trước rồi mới kiểm tra điều kiện. Trong `while`/`do-while` thì nhảy thẳng tới chỗ kiểm tra điều kiện.
:::

:::interview[Giá trị mặc định của các phần tử trong `new int[3]`, `new boolean[2]`, `new String[2]` là gì?]{level=junior}
`0`, `false`, `null`. Biến cục bộ thì không có giá trị mặc định: dùng khi chưa gán sẽ bị lỗi biên dịch.
:::

:::interview[Vì sao `nextLine()` đặt ngay sau `nextInt()` lại trả về chuỗi rỗng?]{level=junior}
`nextInt()` chỉ đọc con số, ký tự xuống dòng vẫn còn trong bộ đệm. `nextLine()` đọc tới ký tự xuống dòng đó ngay, nên trả về chuỗi rỗng. Sửa bằng cách gọi thêm một `nextLine()` để bỏ ký tự đó, hoặc luôn đọc cả dòng rồi tự parse.
:::

:::interview[Byte stream và character stream khác nhau thế nào? Khi nào dùng loại nào?]{level=junior}
Byte stream (`InputStream`/`OutputStream`) đọc ghi byte thô, dùng cho mọi loại dữ liệu nhị phân: ảnh, audio, zip. Character stream (`Reader`/`Writer`) làm việc với ký tự đã giải mã theo một charset, dùng cho text. `InputStreamReader`/`OutputStreamWriter` là cầu nối giữa hai loại, và nên luôn chỉ rõ charset (`StandardCharsets.UTF_8`).
:::

### Mid

:::interview[Java là pass-by-value hay pass-by-reference?]{level=mid}
Luôn là pass-by-value. Với object, giá trị được sao chép là tham chiếu (địa chỉ). Vì vậy hàm sửa được *nội dung* object mà caller đang trỏ tới, nhưng gán lại tham số sang object khác thì không ảnh hưởng gì tới biến của caller.
:::

:::interview[Stack và heap khác nhau thế nào? StackOverflowError và OutOfMemoryError xảy ra khi nào?]{level=mid}
Mỗi thread có stack riêng, chứa các frame với biến cục bộ và tham số; frame được giải phóng ngay khi hàm trả về. Heap dùng chung cho mọi thread, chứa object, và do GC dọn dẹp. `StackOverflowError` xảy ra khi đệ quy quá sâu hoặc không có điểm dừng. `OutOfMemoryError: Java heap space` xảy ra khi object còn được tham chiếu vượt quá `-Xmx`, thường do rò rỉ bộ nhớ (cache không giới hạn, listener không gỡ ra).
:::

:::interview[Mảng 2D trong Java được lưu thế nào? Vì sao duyệt theo hàng nhanh hơn duyệt theo cột?]{level=mid}
Mảng 2D là mảng của các tham chiếu, mỗi hàng là một mảng 1D riêng và có thể dài khác nhau. Các phần tử trong cùng một hàng nằm liền nhau, nên duyệt theo hàng tận dụng được cache line của CPU. Duyệt theo cột thì nhảy qua lại giữa các object khác nhau, dễ bị cache miss.
:::

:::interview[Vì sao phải dùng try-with-resources khi làm việc với file?]{level=mid}
Để `close()` luôn được gọi, kể cả khi có exception. Nhờ đó dữ liệu trong bộ đệm được ghi ra và file descriptor được trả lại. Nếu cả khối try lẫn `close()` cùng ném lỗi, lỗi của `close()` được gắn vào lỗi chính dưới dạng *suppressed exception*, không làm mất lỗi gốc. Mọi class cài đặt `AutoCloseable` đều dùng được cách này.
:::

:::interview[Vì sao copy file bằng `read()` từng byte lại chậm? `BufferedInputStream` giúp gì? Có dùng `available()` để biết kích thước file được không?]{level=mid}
Mỗi `read()` trên `FileInputStream` là một system call, nên file 20 MB tốn hàng chục triệu lần chuyển sang kernel. `BufferedInputStream` đọc từng khối 8 KB vào RAM rồi phục vụ các lần `read()` từ đó. Trong code thật thì dùng `in.transferTo(out)` hoặc `Files.copy`. `available()` chỉ là ước lượng số byte đọc được mà không bị block, là `int` nên bị chặn ở 2 GB, và với socket thường là 0; kích thước file phải lấy bằng `Files.size`.
:::

:::interview[`serialVersionUID` và `transient` dùng để làm gì?]{level=mid}
`serialVersionUID` là số phiên bản của một class `Serializable`. Khi deserialize, số trong dữ liệu khác số của class hiện tại thì ném `InvalidClassException`. Không khai báo thì JVM tự tính từ cấu trúc class, nên một thay đổi nhỏ cũng phá tương thích; vì vậy nên khai báo tường minh. `transient` loại một field khỏi dữ liệu serialize (mật khẩu, cache, connection); đọc lại thì field đó mang giá trị mặc định, không chạy initializer.
:::

### Senior

:::interview[Vì sao `ArrayList` thêm phần tử với chi phí O(1) khấu hao, trong khi bên dưới là mảng cố định?]{level=senior}
Khi mảng đầy, `ArrayList` tạo mảng mới lớn hơn khoảng 1,5 lần rồi copy sang, tốn O(n). Vì mỗi lần nới đều nhân dung lượng lên theo một hệ số, tổng chi phí copy qua n lần thêm là O(n), chia đều ra mỗi lần thêm là O(1). Nếu biết trước kích thước thì khởi tạo sẵn `new ArrayList<>(expectedSize)` để tránh phải copy nhiều lần và đỡ tạo rác cho GC.
:::

:::interview[Cần xử lý một file log 20 GB thì làm thế nào?]{level=senior}
Không dùng `readAllLines`, vì sẽ hết heap. Đọc lười từng dòng bằng `Files.lines` hoặc `BufferedReader`, để bộ nhớ luôn ở mức hằng số; chỉ rõ charset. Nếu cần tốc độ thì chia file theo khoảng byte rồi xử lý song song, dùng memory-mapped file (`FileChannel.map`), hoặc chuyển sang công cụ xử lý luồng hay batch. Nên đo đạc trước khi tối ưu.
:::

:::interview[Vì sao Java serialization bị coi là rủi ro bảo mật? Nên dùng gì thay thế?]{level=senior}
`readObject()` dựng bất kỳ class serializable nào trên classpath theo tên ghi trong dữ liệu và chạy các hook của chúng trước khi ép kiểu, nên kẻ tấn công có thể ghép các class có sẵn thành gadget chain để thực thi mã từ xa. Ngoài ra định dạng này chỉ Java đọc được, dễ vỡ khi class thay đổi, và cồng kềnh. Thay bằng JSON (Jackson, tắt default typing đa hình) hoặc Protobuf/Avro. Nếu buộc phải dùng thì đặt allow-list bằng `ObjectInputFilter` (JEP 290), và ưu tiên record vì record đi qua canonical constructor khi deserialize.
:::

:::interview[Đệ quy so với vòng lặp: khi nào nên chuyển đệ quy sang vòng lặp trong Java?]{level=senior}
Java không tối ưu đệ quy đuôi (tail-call), nên mỗi lần gọi tốn thêm một frame. Đệ quy sâu theo kích thước dữ liệu đầu vào, ví dụ duyệt danh sách liên kết dài hay cây lệch về một phía, có thể làm tràn stack. Khi đó nên chuyển sang vòng lặp với một stack hoặc queue tự quản lý (`ArrayDeque`). Đệ quy vẫn ổn khi độ sâu là O(log n), như duyệt cây cân bằng hay chia để trị.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| iteration | /ˌɪtəˈreɪʃn/ | một lượt lặp; việc lặp | "Each iteration reads one line from the file." |
| infinite loop | /ˈɪnfɪnət luːp/ | vòng lặp vô hạn | "The bug was an infinite loop because the counter was never incremented." |
| off-by-one error | | lỗi lệch một đơn vị | "Using <= instead of < caused an off-by-one error." |
| nested loop | /ˈnestɪd/ | vòng lặp lồng nhau | "Two nested loops give quadratic time complexity." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi hàm | "Each method call pushes a new frame onto the call stack." |
| stack frame | | khung chứa biến cục bộ của một lời gọi | "Local variables live in the stack frame of the current method." |
| scope | /skoʊp/ | phạm vi của biến | "A loop variable goes out of scope when the loop ends." |
| pass-by-value | | truyền tham trị | "Java is strictly pass-by-value; for objects, the reference itself is copied." |
| side effect | /saɪd ɪˈfekt/ | tác dụng phụ (sửa trạng thái bên ngoài) | "A method that mutates its input array has a hidden side effect." |
| contiguous memory | /kənˈtɪɡjuəs/ | bộ nhớ liền kề | "Arrays use contiguous memory, which makes them cache-friendly." |
| jagged array | /ˈdʒæɡɪd/ | mảng răng cưa | "A 2D array in Java can be jagged because each row is a separate array." |
| amortized | /ˈæmərtaɪzd/ | khấu hao (chi phí trung bình) | "ArrayList add is amortized O(1)." |
| buffer | /ˈbʌfər/ | bộ đệm | "nextInt leaves the newline character in the buffer." |
| try-with-resources | | cú pháp tự đóng tài nguyên | "I always wrap file streams in try-with-resources." |
| file descriptor | /dɪˈskrɪptər/ | mã định danh file do hệ điều hành cấp | "Forgetting to close streams can leak file descriptors." |
| lazily | /ˈleɪzɪli/ | một cách lười (chỉ làm khi cần) | "Files.lines reads the file lazily, so memory stays constant." |
| byte stream / character stream | | luồng byte / luồng ký tự | "I use a byte stream for binary files and a reader with an explicit charset for text." |
| system call | /ˈsɪstəm kɔːl/ | lời gọi xuống hệ điều hành | "Buffering cuts the number of system calls from one per byte to one per block." |
| serialization | /ˌsɪriəlaɪˈzeɪʃn/ | chuyển object thành dãy byte | "I'd rather use JSON than Java serialization for anything that crosses a trust boundary." |
| gadget chain | /ˈɡædʒɪt tʃeɪn/ | chuỗi class bị lợi dụng khi deserialize | "Deserializing untrusted data can trigger a gadget chain and lead to remote code execution." |
| time complexity | /kəmˈpleksəti/ | độ phức tạp thời gian | "The sieve reduces the time complexity to O(n log log n)." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
