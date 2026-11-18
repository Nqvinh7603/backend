---
title: "Java cơ bản: biến, kiểu dữ liệu và ép kiểu"
description: "8 kiểu nguyên thuỷ, primitive và reference trong bộ nhớ, wrapper class, quy tắc đặt tên, ép kiểu và tràn số."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [primitive-types, type-casting, wrapper-classes, autoboxing, integer-overflow]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · **3. Biến và kiểu dữ liệu** · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java) · [7. Console và file text](/posts/doc-ghi-file-java) · [8. Byte stream và serialization](/posts/byte-stream-va-serialization)

Chọn sai kiểu dữ liệu là nguồn của những bug khó thấy nhất: tràn số không báo lỗi, tiền tính bằng `double` bị lệch, ép kiểu làm mất dữ liệu âm thầm.

Bài này nói về biến, 8 kiểu nguyên thuỷ, primitive và reference trong bộ nhớ, wrapper class, quy tắc đặt tên và ép kiểu. Hệ nhị phân và bù hai nằm ở bài [toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java), cạnh các toán tử bit. Nên đọc trước [bài về JVM](/posts/java-co-ban) và [Hello World](/posts/hello-world-va-ba-loai-loi-java). Bài tiếp theo là [toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java).

## 1. Biến và kiểu dữ liệu

**Biến** là một cái tên gắn với một vùng nhớ, giá trị trong đó có thể thay đổi khi chương trình chạy. **Kiểu dữ liệu** quyết định vùng nhớ đó lớn bao nhiêu và được phép làm phép toán gì trên nó. Giống như phân loại hộp đựng: hộp đựng số nguyên khác hộp đựng chữ.

### 8 kiểu nguyên thuỷ

| Kiểu | Kích thước | Phạm vi / độ chính xác | Mặc định (khi là field) |
| --- | --- | --- | --- |
| `byte` | 8 bit | -128 … 127 | `0` |
| `short` | 16 bit | -32 768 … 32 767 | `0` |
| `int` | 32 bit | khoảng ±2,1 tỷ (-2³¹ … 2³¹-1) | `0` |
| `long` | 64 bit | khoảng ±9,2 × 10¹⁸ | `0L` |
| `float` | 32 bit | khoảng 6–7 chữ số có nghĩa | `0.0f` |
| `double` | 64 bit | khoảng 15–16 chữ số có nghĩa | `0.0` |
| `char` | 16 bit | một đơn vị UTF-16, từ `'\u0000'` tới `'￿'` | `'\u0000'` |
| `boolean` | không quy định | `true` / `false` | `false` |

:::pitfall[Những hiểu lầm hay gặp về kiểu nguyên thuỷ]{level=junior}
Mấy điểm slide nói chưa chính xác:

- `boolean` **không phải 1 bit**. Đặc tả JVM không quy định kích thước. Thực tế HotSpot dùng 1 byte cho phần tử `boolean[]`, còn trên stack thì lưu như một `int`.
- Giá trị mặc định chỉ áp dụng cho **field** của object và phần tử mảng. **Biến cục bộ không có giá trị mặc định**: dùng khi chưa gán thì code không biên dịch được.
- `'\u0000'` là ký tự NUL, không phải "ký tự rỗng". Java không có literal `''`.
- Slide ghi `float`/`double` chính xác tới "6–7 / 15 chữ số thập phân". Đúng ra là **chữ số có nghĩa**, đếm từ chữ số khác 0 đầu tiên, dù dấu phẩy nằm đâu: `0.123456789f` thành `0.12345679`, còn `1234.56789f` thành `1234.5679`.
- Một `char` không phải lúc nào cũng là một "ký tự" theo nghĩa người đọc thấy. Emoji 😀 cần hai `char` (cặp surrogate), nên `"😀".length() == 2`.
:::

`String` **không phải** kiểu nguyên thuỷ. Nó là một class bất biến (immutable), sẽ nói kỹ ở bài [bài wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string).

### Primitive và reference nằm ở đâu trong bộ nhớ

```mermaid
flowchart LR
  subgraph Stack["Stack (frame của main)"]
    a["int age = 30"]
    s["String name = ref"]
  end
  subgraph Heap
    o["String object 'Vinh'"]
  end
  s --> o
```

Biến primitive cục bộ chứa luôn giá trị. Biến kiểu tham chiếu chỉ chứa *địa chỉ* trỏ tới object nằm trên heap. Nắm được hình này thì sẽ hiểu tại sao truyền mảng vào hàm thì bị sửa, còn truyền `int` thì không (xem [bài vòng lặp và hàm](/posts/java-co-ban-phan-2)).

### Vì sao Java tách primitive và reference

Kiểu tham chiếu gồm `String`, `Object`, mảng (`int[]` cũng là object), các collection (`List`, `Map`, `Set`) và mọi class bạn tự viết. Java giữ 8 kiểu nguyên thuỷ riêng vì **hiệu năng**: một `int` là 4 byte nằm ngay trong biến hoặc field, còn một object cần thêm header (khoảng 12–16 byte), một tham chiếu trỏ tới nó, và một lần đọc bộ nhớ nữa mới lấy được giá trị. Đổi lại, primitive không có method, không nhận `null` và không dùng trực tiếp được với generics.

### Wrapper class, boxing và unboxing

Mỗi kiểu nguyên thuỷ có một class "bọc" tương ứng: `byte → Byte`, `short → Short`, `int → Integer`, `long → Long`, `float → Float`, `double → Double`, `char → Character`, `boolean → Boolean`. Cần wrapper vì collection chỉ chứa object (`List<Integer>`, không có `List<int>`), vì cần biểu diễn "không có giá trị" bằng `null` (cột nullable trong database), và vì wrapper có sẵn các hàm tiện ích.

```java
Integer boxed = 42;                    // autoboxing: compiler viết thành Integer.valueOf(42)
int unboxed = boxed;                   // unboxing: compiler viết thành boxed.intValue()
int parsed = Integer.parseInt("123");  // String -> int, chuỗi sai định dạng ném NumberFormatException
Integer.MAX_VALUE;                     // 2147483647
Character.isDigit('7');                // true
Boolean.parseBoolean("yes");           // false: chỉ "true" (không phân biệt hoa thường) mới là true
```

:::pitfall[Unboxing một wrapper `null` ném `NullPointerException`]{level=junior}
`Map<String, Integer> stock = new HashMap<>(); int q = stock.get("x");` ném `NullPointerException`, vì `get` trả về `null` và compiler đã chèn `.intValue()` vào. Thông báo lỗi từ Java 14 nói rõ điều này: `Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null`. Dùng `getOrDefault("x", 0)` hoặc giữ kiểu `Integer` rồi kiểm tra `null`. Chi tiết về cache của `Integer` và các bẫy khác của wrapper có trong [bài wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string).
:::

### Khai báo, khởi tạo, `var`, `final`

```java
int quantity;            // khai báo: xin một vùng nhớ cho int
quantity = 3;            // khởi tạo/gán: đặt giá trị vào vùng nhớ đó
double price = 19.99;    // khai báo và gán cùng lúc

var total = price * quantity;   // Java 10+: compiler tự suy ra kiểu double
final int MAX_ITEMS = 100;      // gán đúng một lần

long population = 8_100_000_000L;  // phải có hậu tố L, nếu không sẽ lỗi vì vượt int
float ratio = 0.75f;               // literal 0.75 mặc định là double, muốn float thì thêm f
```

Có thể ví như cái cốc: khai báo là lấy một cái cốc rỗng đúng loại, khởi tạo là rót nước vào. Rót nước không hợp với loại cốc (gán `"abc"` vào `int`) thì compiler báo lỗi ngay.

:::tradeoff[Khi nào nên dùng `var`]{level=junior}
`var` vẫn là kiểu tĩnh, chỉ là không phải gõ tên kiểu ra. Nên dùng khi vế phải đã cho thấy rõ kiểu (`var users = new ArrayList<User>()`). Tránh dùng khi vế phải là một lời gọi hàm mà người đọc không đoán được kiểu trả về.
:::

### Đặt tên

Quy ước của Java (mà công cụ như Checkstyle hay Sonar sẽ kiểm tra):

| Loại | Quy ước | Ví dụ |
| --- | --- | --- |
| Biến, method | `camelCase` | `orderTotal`, `findById()` |
| Class, interface, record, enum | `PascalCase` | `OrderService` |
| Hằng số (`static final`) | `UPPER_SNAKE_CASE` | `MAX_RETRY` |
| Package | chữ thường, tên miền ngược | `com.vinhnq.billing` |

Slide có nêu `snake_case` như một cách đặt tên biến. Cách đó hợp lệ về cú pháp nhưng **không phải** quy ước của Java. Gặp `snake_case` trong code Java thường là tên cột database hoặc field JSON.
**Quy tắc bắt buộc** (sai thì không biên dịch được, khác với quy ước ở trên):

- Chỉ gồm chữ cái, chữ số, `_` và `$`. `điểm` cũng hợp lệ (chữ Unicode) nhưng đừng dùng.
- Không bắt đầu bằng chữ số.
- Không trùng từ khoá (`if`, `class`, `new`, `int`...) hay literal `true`, `false`, `null`. Từ Java 9, một mình `_` cũng là từ khoá.
- Phân biệt hoa thường: `total` và `Total` là hai biến khác nhau.

Thử đoán trước khi xem đáp án: `abc`, `1abc`, `ab_c`, `_abc`, `$abc`, `ab-c`, `_123`, `$123`, `if`, `$if`. Không hợp lệ chỉ có `1abc` (bắt đầu bằng số), `ab-c` (dấu `-` là toán tử trừ) và `if` (từ khoá). `$if` hợp lệ vì nó không còn là từ khoá. Hợp lệ không có nghĩa là nên dùng: `$` dành cho code do công cụ sinh ra, `_123` chẳng nói lên điều gì.

### Ép kiểu (casting)

```mermaid
flowchart LR
  byte --> short --> int --> long --> float --> double
  char --> int
```

- **Ép kiểu ngầm định (widening):** đi theo chiều mũi tên, compiler tự làm. Lưu ý `long → float` và `int → float` tuy là tự động nhưng **có thể mất độ chính xác**, vì `float` chỉ có khoảng 24 bit cho phần định trị.
- **Ép kiểu tường minh (narrowing):** đi ngược chiều mũi tên, phải viết `(kiểu)`. Có thể mất dữ liệu mà **không có cảnh báo nào**.

```java
long big = 123_456_789_123L;
float f = big;                 // tự động, nhưng giá trị thành 1.23456790528E11 (đã lệch)

double d = 3.99;
int truncated = (int) d;       // 3: phần lẻ bị cắt, không làm tròn
int negative = (int) -3.99;    // -3: cắt về phía 0
long rounded = Math.round(d);  // 4

int tooBig = 200;
byte b = (byte) tooBig;        // -56: chỉ giữ 8 bit thấp, giá trị bị quấn vòng

char letter = 'A';
int code = letter;             // 65: char tự động lên int
char next = (char) (code + 1); // 'B'

int safe = Math.toIntExact(5_000_000_000L); // ném ArithmeticException thay vì âm thầm cắt
```

:::pitfall[Ép kiểu thu hẹp và tính tiền bằng `double` mất dữ liệu âm thầm]{level=junior}
Ở production: mọi chỗ ép từ `long` xuống `int` (id, size, đơn vị thời gian) nên dùng `Math.toIntExact`. Tính tiền thì **không dùng `double`** mà dùng `BigDecimal` hoặc lưu số nguyên theo đơn vị nhỏ nhất (ví dụ đồng hoặc cent). `0.1 + 0.2` ra `0.30000000000000004`.
:::

### Ký tự cũng là số: ASCII, Unicode và các hệ cơ số

Máy tính chỉ lưu được số, nên mỗi ký tự được gán một mã số. **ASCII** là bảng mã 7 bit (mã 0 tới 127) có từ những năm 1960, gồm chữ cái tiếng Anh, chữ số, dấu câu và một số ký tự điều khiển. Vài mốc nên nhớ:

| Ký tự | Mã (hệ 10) | Hệ 16 | Ghi chú |
| --- | --- | --- | --- |
| `'\n'` | 10 | `0x0A` | xuống dòng (LF) |
| `' '` | 32 | `0x20` | dấu cách |
| `'0'` … `'9'` | 48 … 57 | `0x30` … `0x39` | ký tự `'0'` khác số 0 |
| `'A'` … `'Z'` | 65 … 90 | `0x41` … `0x5A` | |
| `'a'` … `'z'` | 97 … 122 | `0x61` … `0x7A` | chữ thường = chữ hoa + 32 |

Trong Java, `char` là số nguyên không dấu 16 bit, nên làm toán với nó được:

```java
int code = 'e';                    // 101
char letter = (char) 65;           // 'A'
int digit = '7' - '0';             // 7: đổi ký tự chữ số thành giá trị
int gap = 'a' - 'A';               // 32
char upper = (char) ('g' - 32);    // 'G' (code thật thì dùng Character.toUpperCase)

char c = 'A';
c += 1;                            // 'B': phép gán kép tự ép về char
// c = c + 1;                      // lỗi biên dịch: c + 1 có kiểu int

System.out.println('A' + 'B');      // 131: cộng hai char ra int
System.out.println("" + 'A' + 'B'); // AB
```

ASCII chỉ là 128 mã đầu tiên của **Unicode**. Unicode gán mã (gọi là *code point*, viết dạng `U+0110` cho chữ Đ) cho hơn 150 000 ký tự của mọi hệ chữ viết. Java lưu chuỗi theo **UTF-16**: một `char` là một *đơn vị mã UTF-16*, đủ chứa các ký tự từ `U+0000` tới `U+FFFF`; ký tự nằm ngoài khoảng đó, như emoji, cần hai `char`. Vì vậy câu "ép `char` sang `int` để lấy mã ASCII" trong slide chỉ đúng với 128 ký tự đầu: `(int) 'Đ'` ra 272, một mã không có trong bảng ASCII. Khi ghi ra file hoặc gửi qua mạng, chuỗi được mã hoá thành byte, thường là UTF-8. Trong UTF-8, ký tự ASCII vẫn chiếm đúng 1 byte như cũ, và đó là lý do UTF-8 trở thành chuẩn chung.

Bảng ASCII thường in kèm cột hệ 8 (octal) và hệ 16 (hex). Java viết được literal số nguyên ở cả bốn hệ:

```java
int dec = 65;
int hex = 0x41;        // tiền tố 0x: hệ 16
int oct = 0101;        // bắt đầu bằng số 0: hệ 8
int bin = 0b1000001;   // tiền tố 0b: hệ 2 (Java 7+)
// cả bốn đều bằng 65, tức là bằng 'A'

Integer.toHexString(65);    // "41"
Integer.toOctalString(65);  // "101"
Integer.toBinaryString(65); // "1000001"
```

Hex gặp nhiều nhất trong công việc, vì một chữ số hex ứng với đúng 4 bit: màu `0xFF8800`, mã lỗi, địa chỉ bộ nhớ trong log, giá trị hash, escape `A` trong chuỗi.

:::pitfall[Literal số nguyên có số 0 ở đầu là hệ bát phân]{level=junior}
`int code = 010;` in ra `8`, không phải `10`, vì literal bắt đầu bằng `0` được hiểu là hệ 8. Còn `int month = 09;` thì không biên dịch được, vì 8 và 9 không phải chữ số hệ 8. Lỗi này hay gặp khi gõ tháng (`08`), mã bưu chính hay mã chi nhánh dưới dạng số. Những giá trị kiểu "mã" như vậy nên lưu bằng `String`: số 0 ở đầu có ý nghĩa, và bạn không bao giờ cộng trừ chúng.
:::

## Bài tập

Đề đã được viết lại ngắn gọn theo cách của mình. Code đã chạy thử trên JDK 21.

### Nhóm 2: biến và kiểu dữ liệu

**2.1. Phương trình bậc nhất `ax + b = 0`.** Cần xét cả trường hợp `a = 0`, đây là chỗ hay bị quên:

```java
static String solveLinear(double a, double b) {
    if (a == 0) return b == 0 ? "Vô số nghiệm" : "Vô nghiệm";
    return "x = " + (-b / a);
}
```

**2.2. Đổi inch sang cm** (1 inch = 2,54 cm): `return inch * 2.54;`.

**2.3. Đổi độ C ↔ F.** Input là đơn vị hiện tại kèm giá trị, ví dụ `C 40` cho ra `104`, `F 10` cho ra `-12.2`.

```java
static double convertTemperature(char unit, double value) {
    return switch (Character.toUpperCase(unit)) {
        case 'C' -> value * 9 / 5 + 32;
        case 'F' -> (value - 32) * 5 / 9;
        default -> throw new IllegalArgumentException("Đơn vị phải là C hoặc F: " + unit);
    };
}
```

**2.4. Đổi số phút sang năm, ngày, giờ, phút** (một năm = 365 ngày). Ví dụ 71 phút cho ra `0 năm, 0 ngày, 1 giờ, 11 phút`.

```java
static String formatMinutes(long totalMinutes) {
    long perDay = 24 * 60, perYear = 365 * perDay;
    long years = totalMinutes / perYear;
    long days = totalMinutes % perYear / perDay;
    long hours = totalMinutes % perDay / 60;
    long minutes = totalMinutes % 60;
    return "%d năm, %d ngày, %d giờ, %d phút".formatted(years, days, hours, minutes);
}
```

Mẫu chung của bài này là lấy `/` để được phần nguyên của đơn vị lớn và `%` để được phần còn lại. Code thực tế thì dùng `java.time.Duration.ofMinutes(n)`, có sẵn `toDaysPart()`, `toHoursPart()`.

**2.5. Giai thừa n!**

```java
static long factorial(int n) {
    if (n < 0 || n > 20) throw new IllegalArgumentException("n phải trong [0, 20]");
    long result = 1;
    for (int i = 2; i <= n; i++) result *= i;
    return result;
}
```

`21!` đã vượt `long`. Cần số lớn hơn nữa thì dùng `BigInteger`.

**2.7. Số nguyên dương nhỏ hơn 1000 sang số La Mã.** Dùng thuật toán tham lam trên bảng giá trị, trong đó có sẵn cả các cặp trừ như 900 (CM) và 4 (IV):

```java
static String toRoman(int n) {
    if (n <= 0 || n >= 1000) throw new IllegalArgumentException("n phải trong [1, 999]");
    int[] values = {900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1};
    String[] symbols = {"CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"};
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < values.length; i++) {
        while (n >= values[i]) { sb.append(symbols[i]); n -= values[i]; }
    }
    return sb.toString();   // 944 -> CMXLIV
}
```

**2.8. Ba số có phải ba cạnh tam giác không; nếu có thì là loại gì, chu vi và diện tích bao nhiêu.** Diện tích tính bằng công thức Heron. So sánh số thực thì dùng sai số `eps`, không dùng `==`.

```java
static String describeTriangle(double a, double b, double c) {
    if (a <= 0 || b <= 0 || c <= 0 || a + b <= c || a + c <= b || b + c <= a) return "Không phải tam giác";
    final double eps = 1e-9;
    double[] s = {a, b, c};
    java.util.Arrays.sort(s);
    boolean right = Math.abs(s[0] * s[0] + s[1] * s[1] - s[2] * s[2]) < eps;
    boolean equilateral = Math.abs(a - b) < eps && Math.abs(b - c) < eps;
    boolean isosceles = Math.abs(a - b) < eps || Math.abs(b - c) < eps || Math.abs(a - c) < eps;
    String kind = equilateral ? "đều" : isosceles ? (right ? "vuông cân" : "cân") : (right ? "vuông" : "thường");
    double p = (a + b + c) / 2;
    double area = Math.sqrt(p * (p - a) * (p - b) * (p - c));
    return "%s, chu vi=%.2f, diện tích=%.2f".formatted(kind, a + b + c, area);
}
```

**2.9. Số hoàn hảo** là số bằng tổng các ước thực sự của nó, ví dụ 6 = 1 + 2 + 3. Chỉ cần duyệt tới √n, mỗi lần tìm được ước `d` thì cộng luôn cả `n/d`:

```java
static boolean isPerfect(long n) {
    if (n < 2) return false;
    long sum = 1;
    for (long d = 2; d * d <= n; d++) {
        if (n % d == 0) {
            sum += d;
            if (d != n / d) sum += n / d;
        }
    }
    return sum == n;   // 6, 28, 496, 8128
}
```

Độ phức tạp O(√n) thay vì O(n). Với n cỡ 10¹², đó là khác biệt giữa 10⁶ phép tính và 10¹² phép tính.

**2.10. Phương trình bậc hai `ax² + bx + c = 0`.**

```java
static String solveQuadratic(double a, double b, double c) {
    if (a == 0) return solveLinear(b, c);            // suy biến về bậc nhất
    double delta = b * b - 4 * a * c;
    if (delta < 0) return "Vô nghiệm thực";
    if (delta == 0) return "Nghiệm kép x = " + (-b / (2 * a));
    double sqrt = Math.sqrt(delta);
    return "x1 = " + (-b + sqrt) / (2 * a) + ", x2 = " + (-b - sqrt) / (2 * a);
}
```

**2.11. Rút tiền với ít tờ nhất** từ các mệnh giá 500, 200, 100, 20, 10, 5, 2, 1.

```java
static java.util.Map<Integer, Integer> withdraw(int amount) {
    int[] notes = {500, 200, 100, 20, 10, 5, 2, 1};
    var result = new java.util.LinkedHashMap<Integer, Integer>();
    for (int note : notes) {
        if (amount >= note) { result.put(note, amount / note); amount %= note; }
    }
    return result;   // 1288 -> {500=2, 200=1, 20=4, 5=1, 2=1, 1=1}, tổng 10 tờ
}
```

:::tradeoff[Tham lam hay quy hoạch động khi đổi tiền]{level=mid}
Rút tiền theo kiểu tham lam với mệnh giá 500, 200, 100, 20, 10, 5, 2, 1 (lấy tối đa tờ lớn nhất rồi mới xuống tờ nhỏ hơn) cho kết quả tối ưu vì bộ mệnh giá này là hệ "chuẩn" (canonical). Với bộ mệnh giá bất kỳ, ví dụ {1, 3, 4} và số tiền 6, tham lam cho 4+1+1 (3 tờ) trong khi tối ưu là 3+3 (2 tờ). Lúc đó phải dùng quy hoạch động.
:::

**2.12. Lên đơn hàng** (chỉ có trong bản slide thứ hai): nhập tên, giá, số lượng của 3 sản phẩm, tính giá trung bình và tổng tiền đơn hàng.

```java
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Scanner;

public class OrderDemo {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        BigDecimal sumPrice = BigDecimal.ZERO, total = BigDecimal.ZERO;
        for (int i = 1; i <= 3; i++) {
            System.out.print("Tên SP " + i + ": ");
            String name = in.nextLine();
            System.out.print("Giá: ");
            BigDecimal price = new BigDecimal(in.nextLine().trim());
            System.out.print("Số lượng: ");
            int qty = Integer.parseInt(in.nextLine().trim());
            sumPrice = sumPrice.add(price);
            total = total.add(price.multiply(BigDecimal.valueOf(qty)));
            System.out.println("Đã thêm " + name);
        }
        System.out.println("Giá trung bình: " + sumPrice.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP));
        System.out.println("Tổng đơn: " + total);
    }
}
```

Tiền dùng `BigDecimal`. Mọi giá trị đều đọc bằng `nextLine()` rồi tự parse, để tránh lỗi trộn `nextInt` với `nextLine` (giải thích ở [bài nhập xuất console và file](/posts/doc-ghi-file-java)).

### Lab 01: nhập từ bàn phím và in kết quả

Đề (viết lại): (1) nhập tên và điểm trung bình của một sinh viên, in ra dạng `"Eric" có điểm = 9.6`; (2) nhập hai cạnh hình chữ nhật, in chu vi, diện tích và cạnh ngắn hơn; (3) nhập cạnh khối lập phương, in thể tích.

```java
import java.util.Locale;
import java.util.Scanner;

public class Lab01 {
    // Đọc cả dòng rồi tự parse: tránh bẫy nextDouble() + nextLine(), chấp nhận cả "9,6" và "9.6"
    static double readNumber(Scanner in, String prompt, double min, double max) {
        while (true) {
            System.out.print(prompt);
            String raw = in.nextLine().trim().replace(',', '.');
            try {
                double value = Double.parseDouble(raw);
                if (value >= min && value <= max) return value;
            } catch (NumberFormatException ignored) {
                // rơi xuống dòng báo lỗi bên dưới
            }
            System.out.printf("Cần một số trong [%s, %s], bạn nhập \"%s\"%n", min, max, raw);
        }
    }

    static double perimeter(double length, double width) { return 2 * (length + width); }
    static double area(double length, double width)      { return length * width; }
    static double cubeVolume(double edge)                 { return edge * edge * edge; }

    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        double minSide = 0.001, maxSide = 1_000_000;   // cạnh phải dương; chặn trên để loại dữ liệu vô lý

        // Bài 1: tên và điểm trung bình
        System.out.print("Tên sinh viên: ");
        String name = in.nextLine().strip();
        double score = readNumber(in, "Điểm trung bình: ", 0, 10);
        System.out.printf(Locale.ROOT, "\"%s\" có điểm = %.1f%n", name, score);

        // Bài 2: hình chữ nhật
        double length = readNumber(in, "Cạnh thứ nhất: ", minSide, maxSide);
        double width = readNumber(in, "Cạnh thứ hai: ", minSide, maxSide);
        System.out.printf(Locale.ROOT, "Chu vi: %.2f%nDiện tích: %.2f%nCạnh nhỏ nhất: %.2f%n",
                perimeter(length, width), area(length, width), Math.min(length, width));

        // Bài 3: khối lập phương
        double edge = readNumber(in, "Cạnh khối lập phương: ", minSide, maxSide);
        System.out.printf(Locale.ROOT, "Thể tích: %.2f%n", cubeVolume(edge));
    }
}
```

Input `Eric`, `9,6`, `abc`, `4`, `-2`, `2.5`, `3` cho ra `"Eric" có điểm = 9.6`, hỏi lại khi gặp `abc` và `-2`, rồi in `13.00`, `10.00`, `2.50`, `27.00`.

- Đề gợi ý `Math.pow(canh, 3)`. Cách đó đúng nhưng `pow` là hàm tổng quát cho số mũ thực, chậm hơn và luôn trả về `double`. Với số mũ nguyên nhỏ, `edge * edge * edge` rõ ràng và chính xác hơn.
- `Locale.ROOT` giữ dấu chấm thập phân. Không có nó, máy đặt locale tiếng Việt sẽ in `9,6`.
- Một senior sẽ làm thêm: tách phần tính toán (thuần, không I/O) ra để viết unit test; dùng `BigDecimal` nếu đây là điểm số cần làm tròn theo quy chế; và với input từ người dùng, luôn kiểm tra khoảng giá trị thay vì tin rằng họ nhập đúng.

## Câu hỏi phỏng vấn

### Junior

:::interview[Java có 8 kiểu nguyên thuỷ nào? String có phải kiểu nguyên thuỷ không?]{level=junior}
`byte, short, int, long, float, double, char, boolean`. `String` là class (kiểu tham chiếu) và bất biến; được compiler hỗ trợ literal `"..."` và toán tử `+`.
:::

:::interview[Tên nào hợp lệ: `1abc`, `_123`, `$if`, `ab-c`, `if`?]{level=junior}
Hợp lệ: `_123` và `$if`. Không hợp lệ: `1abc` (bắt đầu bằng chữ số), `ab-c` (`-` là toán tử), `if` (từ khoá). Quy tắc: chỉ gồm chữ cái, chữ số, `_`, `$`, không bắt đầu bằng số, không trùng từ khoá hay `true/false/null`, và `_` đứng một mình là từ khoá từ Java 9. Hợp lệ khác với đúng quy ước: biến dùng `camelCase`, hằng số dùng `UPPER_SNAKE_CASE`.
:::

:::interview[Wrapper class dùng để làm gì? Autoboxing là gì?]{level=junior}
Wrapper (`Integer`, `Long`, `Double`...) bọc giá trị nguyên thuỷ thành object để dùng được với collection và generics, để biểu diễn `null`, và để có các hàm tiện ích như `Integer.parseInt`. Autoboxing là compiler tự đổi `int` thành `Integer` (gọi `Integer.valueOf`); unboxing là chiều ngược lại (gọi `intValue()`). Bẫy: unboxing một giá trị `null` ném `NullPointerException`, và so sánh hai wrapper bằng `==` là so sánh địa chỉ.
:::

:::interview[Biến cục bộ có giá trị mặc định không?]{level=junior}
Không. Chỉ field của object và phần tử mảng mới có giá trị mặc định (`0`, `false`, `null`...). Đọc một biến cục bộ chưa được gán thì code không biên dịch được ("variable might not have been initialized"). Đây là cách compiler chặn lỗi dùng giá trị rác như trong C.
:::

:::interview[`'a' + 1` có kiểu gì? Vì sao `c = c + 1` với `char c` bị lỗi còn `c += 1` thì không?]{level=junior}
Trong phép toán số học, `char` (cũng như `byte`, `short`) được nâng lên `int` trước khi tính, nên `'a' + 1` là `int` 98. Gán một `int` vào biến `char` là ép kiểu thu hẹp, phải viết rõ `c = (char) (c + 1)`, nếu không compiler báo lỗi. Phép gán kép `c += 1` thì đã ngầm chứa phép ép kiểu đó, nên biên dịch được. Cùng lý do, `'A' + 'B'` in ra 131 chứ không phải `AB`.
:::

### Mid

:::interview[Ép kiểu ngầm định và tường minh khác nhau thế nào? Cho ví dụ mất dữ liệu.]{level=mid}
Ngầm định là đi từ kiểu hẹp sang kiểu rộng, compiler tự làm. Tường minh là đi từ rộng sang hẹp, phải viết `(type)`. Ví dụ `(byte) 200 == -56` (chỉ giữ 8 bit thấp), `(int) 3.99 == 3` (cắt phần lẻ). Ngay cả chuyển ngầm `long → float` cũng có thể mất độ chính xác.
:::

:::interview[Vì sao `0.1 + 0.2 != 0.3`? Tính tiền thì làm thế nào?]{level=mid}
`double` lưu dạng nhị phân theo IEEE 754, và 0,1 không biểu diễn chính xác được ở hệ 2. Tính tiền thì dùng `BigDecimal` (tạo từ `String`, chỉ rõ `RoundingMode`) hoặc lưu số nguyên theo đơn vị nhỏ nhất (cent, đồng) bằng `long`.
:::

:::interview[`var` có làm Java thành ngôn ngữ kiểu động không?]{level=mid}
Không. `var` chỉ là suy luận kiểu lúc biên dịch cho biến cục bộ: `var list = new ArrayList<String>()` có kiểu `ArrayList<String>` cố định, gán `list = 5` sau đó sẽ lỗi biên dịch. `var` không dùng được cho field, tham số method hay kiểu trả về, và phải có giá trị khởi tạo (không viết `var x;` hay `var x = null;`).
:::

:::interview[Biến primitive và object nằm ở đâu trong bộ nhớ?]{level=mid}
Biến cục bộ (cả primitive lẫn tham chiếu) nằm trong stack frame của method đang chạy. Object, kể cả mảng, nằm trên heap; biến tham chiếu chỉ chứa địa chỉ trỏ tới nó. Primitive là field của object thì nằm trong object đó, tức là trên heap. Chi tiết thêm: JIT có escape analysis, nên một object không "thoát" ra khỏi method có thể được tách thành các biến vô hướng và không cần cấp phát trên heap nữa.
:::

### Senior

:::interview[Tràn số nguyên có ném exception không? Phòng tránh thế nào trong code production?]{level=senior}
Không. Số được lưu theo bù hai nên tràn là quay vòng âm thầm (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`). Cách phòng: dùng `Math.addExact`, `multiplyExact`, `toIntExact` để ném `ArithmeticException`; dùng `long` cho tiền, bộ đếm, timestamp; dùng `BigInteger` khi không biết trước giới hạn. Một bug kinh điển là tính trung điểm `(lo + hi) / 2` trong binary search bị tràn; nên viết `lo + (hi - lo) / 2` hoặc `(lo + hi) >>> 1`.
:::

:::interview[Vì sao không có `List<int>`? Boxing tốn kém thế nào với dữ liệu lớn?]{level=senior}
Generics bị xoá kiểu (type erasure) về `Object`, mà primitive không phải `Object`, nên tham số kiểu phải là kiểu tham chiếu. Một `List<Integer>` một triệu phần tử gồm một mảng tham chiếu (4–8 byte mỗi ô) cộng một triệu object `Integer` (khoảng 16 byte mỗi object) nằm rải rác trên heap, so với 4 MB liền nhau của `int[]`: tốn gấp 4–5 lần bộ nhớ, nhiều cache miss và tăng áp lực lên GC. Với dữ liệu số lớn thì dùng mảng primitive, `IntStream`, hoặc thư viện collection chuyên cho primitive (fastutil, Eclipse Collections). Project Valhalla đang hướng tới việc cho phép generics trên kiểu giá trị.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| primitive type | /ˈprɪmətɪv/ | kiểu nguyên thuỷ | "Java has eight primitive types, and String is not one of them." |
| reference type | /ˈrefərəns/ | kiểu tham chiếu | "A reference type variable holds a pointer to an object on the heap." |
| widening / narrowing conversion | /ˈwaɪdnɪŋ/ /ˈnæroʊɪŋ/ | ép kiểu mở rộng / thu hẹp | "Narrowing conversions require an explicit cast and may lose data." |
| overflow | /ˈoʊvərfloʊ/ | tràn số | "Integer overflow wraps around silently, so I use Math.addExact." |
| precision | /prɪˈsɪʒn/ | độ chính xác | "Floating-point types lose precision, so money should use BigDecimal." |
| type inference | /ˈɪnfərəns/ | suy luận kiểu | "var relies on local type inference; it is still statically typed." |
| autoboxing | /ˈɔːtoʊbɑːksɪŋ/ | tự động đóng gói primitive thành wrapper | "Autoboxing can hide a NullPointerException when a wrapper is null." |
| identifier | /aɪˈdentɪfaɪər/ | định danh (tên biến, class...) | "An identifier can't start with a digit or be a reserved keyword." |
| wrapper class | /ˈræpər/ | lớp bọc của kiểu nguyên thuỷ | "Collections only hold objects, so ints are boxed into the Integer wrapper class." |
| unboxing | /ʌnˈbɑːksɪŋ/ | mở gói wrapper về primitive | "Unboxing a null Integer throws a NullPointerException." |
| code point | /koʊd pɔɪnt/ | mã số Unicode của một ký tự | "An emoji is one code point but two chars in Java." |
| character encoding | /ˈkærəktər ɪnˈkoʊdɪŋ/ | bảng mã, cách đổi ký tự thành byte | "Always pass the character encoding explicitly, usually UTF-8." |
| significant digits | /sɪɡˈnɪfɪkənt/ | chữ số có nghĩa | "A float keeps about seven significant digits, not seven decimal places." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
