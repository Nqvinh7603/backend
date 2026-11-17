---
title: "Java cơ bản (phần 1): JVM, biến, kiểu dữ liệu, toán tử và rẽ nhánh"
description: "Từ Hello World tới cách JVM chạy code, 8 kiểu nguyên thuỷ, ép kiểu, toán tử, if/switch và những cái bẫy hay gặp khi đi phỏng vấn."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [jvm, primitive-types, type-casting, operators, switch-expression]
---

Muốn viết backend bằng Java (Spring Boot, microservice, batch job...) thì trước hết phải nắm chắc phần nền: chương trình Java chạy như thế nào, dữ liệu nằm trong bộ nhớ ra sao, phép tính nào âm thầm sai. Mấy thứ này nhìn thì đơn giản, nhưng phần lớn bug "khó hiểu" ngoài production (tràn số, so sánh `Integer` bằng `==`, tiền bị lệch vài đồng) đều bắt nguồn từ đây.

Bài này là phần 1, gồm: giới thiệu Java và môi trường, biến và kiểu dữ liệu, toán tử, câu điều kiện. [Phần 2](/posts/java-co-ban-phan-2) nói về vòng lặp, hàm, mảng và đọc ghi file.

## 1. Ngôn ngữ lập trình và vị trí của Java

Phần mềm chỉ là một chuỗi lệnh bảo máy tính phải làm gì. Có ba "tầng" ngôn ngữ:

| Tầng | Đặc điểm | Ví dụ |
| --- | --- | --- |
| Ngôn ngữ máy | Chuỗi bit mà CPU hiểu trực tiếp, mỗi dòng CPU một bộ lệnh khác nhau | `10110000 01100001` |
| Hợp ngữ (assembly) | Tên gợi nhớ cho từng lệnh máy, vẫn phải hiểu thanh ghi, bộ nhớ. Cần **assembler** để dịch ra mã máy | `mov eax, 2` / `add eax, 3` |
| Ngôn ngữ bậc cao | Gần ngôn ngữ tự nhiên, không phải nghĩ tới thanh ghi | Java, Go, Python, C |

Một chỗ cần nói cho đúng: "viết một lần, chạy mọi nơi" (*write once, run anywhere*) **không phải** tính chất chung của ngôn ngữ bậc cao. Code C phải biên dịch lại cho từng hệ điều hành và kiến trúc CPU. Java làm được việc đó là nhờ **JVM**.

### Java chạy như thế nào

```mermaid
flowchart LR
  A[Hello.java] -->|javac| B[Hello.class<br/>bytecode]
  B --> C[JVM]
  C --> D[Class loader<br/>+ verifier]
  D --> E[Interpreter]
  E -->|code nóng| F[JIT compiler<br/>C1/C2]
  F --> G[Mã máy native]
  E --> G
```

- `javac` dịch mã nguồn sang **bytecode**: một tập lệnh trung gian, không phụ thuộc CPU.
- JVM của từng nền tảng (Windows, macOS, Linux, ARM...) nạp và chạy bytecode đó. Lúc đầu JVM thông dịch; đoạn code nào chạy nhiều (hot spot) sẽ được **JIT** biên dịch thành mã máy và tối ưu dựa trên cách chương trình thực sự chạy. Vì vậy Java "khởi động chậm, chạy lâu thì nhanh", và người ta hay nói tới chuyện *warm-up* khi benchmark.
- Từ Java 11 có thể chạy thẳng `java Hello.java` mà không cần gọi `javac` trước (chương trình một file).

### JDK, JRE, JVM

| Thành phần | Gồm những gì | Ai cần |
| --- | --- | --- |
| JVM | Máy ảo chạy bytecode: class loader, bộ thu gom rác (GC), JIT | Có sẵn trong JRE/JDK |
| JRE | JVM + thư viện chuẩn (`java.lang`, `java.util`...) | Chạy ứng dụng |
| JDK | JRE + công cụ phát triển: `javac`, `jar`, `jshell`, `jdb`, `jcmd`, `jfr`... | Lập trình viên |

Từ Java 11, Oracle không phát hành JRE riêng nữa. Muốn có runtime gọn để deploy thì dùng `jlink` tự đóng gói, hoặc dùng Docker image JRE của Eclipse Temurin.

### Vì sao chọn Java cho backend

- Hệ sinh thái rất lớn: Spring, Hibernate, Kafka client, các thư viện test...
- JVM đã được tối ưu suốt gần 30 năm: GC hiện đại (G1, ZGC), JIT, công cụ quan sát (JFR, JMC).
- Kiểu tĩnh, nên refactor codebase lớn an toàn hơn, IDE hỗ trợ tốt.
- Tương thích ngược tốt, nhiều doanh nghiệp lớn đang dùng, nhu cầu tuyển dụng cao.
- Java ra đời năm 1995 (Sun Microsystems), Oracle mua lại Sun năm 2010. Bản phân phối mã nguồn mở OpenJDK được nhiều hãng build lại: Temurin, Corretto, Zulu...

**Slide cũ cần cập nhật:** slide ghi "JDK mới nhất là 22". Java ra bản mới mỗi 6 tháng, và cứ 2 năm có một bản LTS: 17 (2021), 21 (2023), 25 (2025). Dự án mới nên chọn bản LTS mới nhất (21 hoặc 25). Ngoài ra, slide gọi Java là "thuần hướng đối tượng". Thực ra Java **không thuần** OOP, vì có 8 kiểu nguyên thuỷ không phải object.

### Môi trường

- IDE: IntelliJ IDEA. JetBrains đã gộp bản Community và Ultimate thành một bản cài duy nhất: phần lõi miễn phí, tính năng nâng cao cần trả phí. IntelliJ có thể tải JDK giúp bạn (File → Project Structure → SDK), nhưng bản thân IDE không thay thế JDK.
- Có nhiều JDK trên máy thì dùng SDKMAN!, jenv hoặc asdf để chuyển qua lại.
- Kiểm tra: `java -version`, `javac -version`.

## 2. Hello World và cú pháp tối thiểu

```java
public class Greeting {
    public static void main(String[] args) {
        // In một dòng rồi xuống dòng
        System.out.println("Xin chào backend!");
        /* print không xuống dòng */
        System.out.print("Hai cộng ba = ");
        System.out.println(2 + 3);
    }
}
```

- `public class Greeting`: một file có tối đa một class `public`, và tên file phải trùng tên class đó (`Greeting.java`).
- `public static void main(String[] args)`: điểm bắt đầu chương trình. Phải là `static` vì JVM gọi nó khi chưa có object nào được tạo.
- `print` in liền, `println` in xong thì xuống dòng. Chuỗi đặt trong `"..."`, mỗi câu lệnh kết thúc bằng `;`.
- Comment: `//` cho một dòng, `/* ... */` cho nhiều dòng, `/** ... */` là Javadoc.
- Toán tử số học `+ - * / %`. **Bẫy đầu tiên:** hai số nguyên chia nhau thì kết quả là số nguyên, phần lẻ bị cắt bỏ: `7 / 2 == 3`. Chỉ cần một vế là số thực thì kết quả là số thực: `7.0 / 2 == 3.5`.

:::til[Compact source file của Java 25]{level=junior}
Từ Java 25, một chương trình nhỏ có thể viết gọn thành `void main() { IO.println("Hi"); }` (compact source file). Code production vẫn viết class đầy đủ với `public static void main(String[] args)`.
:::

### Ba loại lỗi

| Loại | Khi nào phát hiện | Ví dụ |
| --- | --- | --- |
| Lỗi cú pháp (compile error) | Lúc `javac` biên dịch | Thiếu `;`, gõ sai tên biến |
| Lỗi runtime (exception) | Lúc chạy | `1 / 0` ném `ArithmeticException`, truy cập `null` ném `NullPointerException` |
| Lỗi logic | Không có báo lỗi nào, chỉ ra kết quả sai | Dùng `/` của số nguyên khi tính trung bình |

Lỗi logic là nguy hiểm nhất vì không có gì báo hiệu. Cách phòng là viết unit test và kiểm tra cả các trường hợp biên.

:::pitfall[`1 / 0` ném lỗi còn `1.0 / 0` ra `Infinity`]{level=junior}
Chia số nguyên `1 / 0` ném exception, còn `1.0 / 0` cho ra `Infinity` và `0.0 / 0` cho ra `NaN`. Số thực tuân theo chuẩn IEEE 754 nên không ném lỗi.
:::

## 3. Biến và kiểu dữ liệu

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
- Một `char` không phải lúc nào cũng là một "ký tự" theo nghĩa người đọc thấy. Emoji 😀 cần hai `char` (cặp surrogate), nên `"😀".length() == 2`.
:::

`String` **không phải** kiểu nguyên thuỷ. Nó là một class bất biến (immutable), sẽ nói kỹ ở bài [OOP phần 2](/posts/lap-trinh-huong-doi-tuong-phan-2).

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

Biến primitive cục bộ chứa luôn giá trị. Biến kiểu tham chiếu chỉ chứa *địa chỉ* trỏ tới object nằm trên heap. Nắm được hình này thì sẽ hiểu tại sao truyền mảng vào hàm thì bị sửa, còn truyền `int` thì không (xem phần 2).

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

### Bit, byte và hệ nhị phân

- 1 byte = 8 bit. Viết `b` là bit, `B` là byte. Mạng 100 Mbps tức là 100 megabit/giây, khoảng 12,5 MB/giây.
- Tiền tố SI: 1 KB = 1000 B. Tiền tố nhị phân: 1 KiB = 1024 B. RAM và `-Xmx512m` của JVM dùng hệ 1024. Slide chỉ nêu 1 KB = 1000 B, đó mới là một nửa câu chuyện.

**Nhị phân sang thập phân:** lấy từng bit nhân với luỹ thừa của 2 theo vị trí (đếm từ phải, bắt đầu từ 0) rồi cộng lại.
`1101₂ = 1·2³ + 1·2² + 0·2¹ + 1·2⁰ = 8 + 4 + 0 + 1 = 13`.

**Thập phân sang nhị phân:** chia liên tục cho 2, ghi lại số dư, rồi đọc các số dư từ dưới lên.
`13 → 6 dư 1 → 3 dư 0 → 1 dư 1 → 0 dư 1`, đọc ngược được `1101`.

:::pitfall[`Integer.MAX_VALUE + 1` quay vòng về `MIN_VALUE` mà không báo lỗi]{level=junior}
Số âm được lưu theo **bù hai** (two's complement): đảo hết các bit rồi cộng 1. Vì vậy `Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`, tràn số không ném lỗi mà quay vòng. Java có sẵn `Integer.toBinaryString`, `Integer.parseInt("1101", 2)`, `Integer.toHexString`.
:::

## 4. Toán tử

### Số học và gán

```java
int a = 17, b = 5;
a + b;   // 22
a - b;   // 12
a * b;   // 85
a / b;   // 3   (chia nguyên)
a % b;   // 2   (phần dư)
-17 / 5; // -3  (cắt về phía 0)
-17 % 5; // -2  (dấu của phần dư theo số bị chia)
Math.floorMod(-17, 5); // 3, hữu ích khi tính chỉ số vòng tròn hoặc hash bucket

int x = 10;
x += 3;  // x = x + 3  -> 13
x -= 1;  // 12
x *= 2;  // 24
x /= 5;  // 4
x %= 3;  // 1
```

Toán tử gán kép có ép kiểu ngầm: `short s = 1; s += 5;` biên dịch được, còn `s = s + 5;` thì không, vì `s + 5` có kiểu `int`. Khi tính toán, `byte`, `short`, `char` luôn được nâng lên `int` trước.

### So sánh và logic

| Toán tử | Ý nghĩa |
| --- | --- |
| `==`, `!=` | bằng, khác |
| `>`, `>=`, `<`, `<=` | lớn hơn, lớn hơn hoặc bằng, nhỏ hơn, nhỏ hơn hoặc bằng |
| `&&` | VÀ, **ngắn mạch**: vế trái `false` thì không xét vế phải |
| `\|\|` | HOẶC, ngắn mạch: vế trái `true` thì không xét vế phải |
| `!` | phủ định |

```java
int score = 72;
boolean passed = score >= 50;                 // true
boolean excellent = score >= 90 && passed;    // false
boolean retry = !passed || score < 75;        // true

// Ngắn mạch giúp tránh NullPointerException:
if (user != null && user.isActive()) { ... }
```

:::pitfall[`==` trên `Integer` chỉ đúng trong vùng cache -128..127]{level=junior}
Với **object**, `==` so sánh *địa chỉ*, còn `equals()` so sánh *nội dung*. Đây là câu hỏi phỏng vấn kinh điển:

```java
Integer x = 127, y = 127;
x == y;          // true: Integer cache giữ sẵn các giá trị từ -128 tới 127
Integer m = 128, n = 128;
m == n;          // false: hai object khác nhau
m.equals(n);     // true
```
:::

### Tăng/giảm: tiền tố và hậu tố

| Biểu thức (ban đầu `a = 5`) | Thứ tự thực hiện | Kết quả |
| --- | --- | --- |
| `b = a++` | gán `b = a` trước, rồi mới tăng `a` | `b = 5`, `a = 6` |
| `b = ++a` | tăng `a` trước, rồi mới gán | `a = 6`, `b = 6` |
| `b = a--` | gán trước, giảm sau | `b = 5`, `a = 4` |
| `b = --a` | giảm trước, gán sau | `a = 4`, `b = 4` |

Đứng một mình (`a++;` hoặc `++a;`) thì hai cách như nhau. **Slide có một comment sai:** ví dụ `g = f--` được chú thích là "f = f - 1; g = f". Đúng ra là `g = f;` rồi mới `f = f - 1` (output in ra `g : 2, f : 1` mới là đúng). Câu đố hay gặp: `int x = 5; x = x++;` thì `x` vẫn bằng `5`, vì giá trị cũ được tính ra trước, `x` tăng lên 6, rồi giá trị cũ lại được gán đè vào `x`.

:::pitfall[`i++` không atomic]{level=mid}
`i++` **không atomic**. Nó gồm ba bước đọc, cộng, ghi. Nhiều thread cùng chạy `count++` sẽ mất bớt lượt cộng. Ở backend, bộ đếm dùng chung phải dùng `AtomicInteger`/`LongAdder` hoặc khoá.
:::

### Toán tử ba ngôi, `instanceof`, bit

```java
String label = stock > 0 ? "Còn hàng" : "Hết hàng";

Object o = "hello";
if (o instanceof String s && s.length() > 3) {   // pattern matching, Java 16+
    System.out.println(s.toUpperCase());
}

int flags = 0b0101;
flags & 0b0100;   // AND: kiểm tra bit
flags | 0b0010;   // OR: bật bit
flags ^ 0b0001;   // XOR: đảo bit
~flags;           // NOT
1 << 10;          // 1024, dịch trái = nhân với 2^n
-16 >> 2;         // -4, dịch phải giữ dấu
-16 >>> 28;       // 15, dịch phải không giữ dấu (chèn 0 vào bên trái)
```

Toán tử bit gặp ở bitmask quyền (permission), feature flag, hàm băm (`HashMap` dùng `h ^ (h >>> 16)`), hoặc kiểm tra luỹ thừa của 2: `(n & (n - 1)) == 0`.

### Thứ tự ưu tiên (rút gọn)

`()` > hậu tố `a++` > tiền tố `++a`, `!`, ép kiểu > `* / %` > `+ -` > `<< >>` > `< > instanceof` > `== !=` > `&` > `^` > `|` > `&&` > `||` > `?:` > `=` và `+=`...

Không chắc thì cứ thêm ngoặc. Ví dụ hay bị hỏi: `"" + 1 + 2` cho ra `"12"`, còn `1 + 2 + ""` cho ra `"3"`, vì phép `+` đi từ trái sang phải.

## 5. Rẽ nhánh

### if / else if / else

```java
static String classify(int temperature) {
    if (temperature < 0) {
        return "Đóng băng";
    } else if (temperature < 25) {
        return "Mát";
    } else {
        return "Nóng";
    }
}
```

Điều kiện được xét lần lượt từ trên xuống, **chỉ một nhánh** chạy. Code thực tế hay dùng *guard clause*: gặp trường hợp không hợp lệ thì `return` hoặc `throw` ngay ở đầu hàm để code đỡ lồng nhiều tầng.

```java
static BigDecimal discount(Order order) {
    if (order == null) throw new IllegalArgumentException("order is required");
    if (!order.isPaid()) return BigDecimal.ZERO;
    // phần logic chính không phải lồng trong if nào
    return order.total().multiply(new BigDecimal("0.05"));
}
```

### Toán tử ba ngôi

Dùng cho phép chọn ngắn gọn giữa hai giá trị. Đừng lồng ba ngôi trong ba ngôi, vì rất khó đọc.

:::pitfall[Ba ngôi trộn `int` và `Integer` có thể ném `NullPointerException`]{level=mid}
`Integer v = flag ? 1 : nullableInteger;` có thể ném `NullPointerException`, vì biểu thức bị ép về `int` rồi mới tự đóng gói lại.
:::

### switch: cổ điển và hiện đại

Cách viết cổ điển, mỗi case phải có `break`. Quên `break` là code chạy *lọt* (fall-through) xuống case bên dưới:

```java
int month = 4;
int days;
switch (month) {
    case 2:
        days = 28;
        break;
    case 4: case 6: case 9: case 11:   // gộp các case có cùng xử lý
        days = 30;
        break;
    default:
        days = 31;
}
```

**Switch expression (Java 14+)** dùng mũi tên, không lọt case, trả về giá trị, và compiler bắt buộc phải xử lý hết các trường hợp khi switch trên enum hoặc sealed type:

```java
String dayName = switch (day) {
    case 1 -> "Chủ nhật";
    case 2, 3, 4, 5, 6, 7 -> "Thứ " + day;
    default -> throw new IllegalArgumentException("Ngày không hợp lệ: " + day);
};
```

:::til[Pattern matching cho switch (Java 21)]{level=mid}
**Pattern matching cho switch (Java 21)** cho phép switch trên kiểu dữ liệu, kèm điều kiện `when`:

```java
static String describe(Object o) {
    return switch (o) {
        case null -> "null";
        case Integer i when i > 100 -> "số lớn " + i;
        case Integer i -> "số " + i;
        case String s -> "chuỗi dài " + s.length();
        default -> "kiểu khác";
    };
}
```
:::

Kiểu được switch: `byte`, `short`, `char`, `int` cùng wrapper của chúng, `String`, `enum`, và từ Java 21 là bất kỳ kiểu tham chiếu nào (khi dùng pattern). `long`, `float`, `double`, `boolean` **không** dùng được ở switch cổ điển. Slide ghi "var" trong danh sách kiểu, nhưng `var` không phải kiểu: nó chỉ là biến có kiểu được suy ra từ một trong các kiểu trên. Nhãn `case` phải là hằng số lúc biên dịch.

:::tradeoff[`if`/`else if` hay `switch`]{level=junior}
| | if / else if | switch |
| --- | --- | --- |
| Điều kiện | Bất kỳ biểu thức boolean nào, kể cả khoảng giá trị | So khớp giá trị cụ thể (hoặc pattern ở Java 21) |
| Kiểu | Bất kỳ | Giới hạn như trên |
| Số nhánh chạy | Đúng một | Một, hoặc nhiều nếu quên `break` (cổ điển) |
| Kiểm tra đủ trường hợp | Không | Có, với switch expression trên enum/sealed |

Khi một chuỗi `if/switch` theo "loại" cứ dài ra mãi, thường đó là dấu hiệu nên chuyển sang **đa hình** (xem bài [OOP](/posts/lap-trinh-huong-doi-tuong)) hoặc dùng `Map<Key, Handler>`.
:::

## Bài tập

Chỉ có ý tưởng chính của đề, đã viết lại theo cách của mình. Code đã chạy thử trên JDK 21.

### Nhóm 1: chỉ dùng lệnh in và biểu thức (buổi Intro)

Đề nhóm này yêu cầu **không khai báo biến, không dùng vòng lặp**, chỉ in kết quả của biểu thức.

**1.1. In ba dòng chào mừng** (về Java, về khoa học máy tính, về lập trình): ba lệnh `System.out.println`.

**1.2. In một hình mẫu bằng ký tự** và **1.3. In một bảng số**. Hình mẫu gốc nằm trong ảnh của slide nên mình tự chọn: chữ "J" bằng dấu `*` và bảng `n, n², n³`.

```java
System.out.println("    J");
System.out.println("    J");
System.out.println("J   J");
System.out.println(" JJJ ");

System.out.printf("%-4s%-6s%-6s%n", "n", "n^2", "n^3");
System.out.printf("%-4d%-6d%-6d%n", 1, 1 * 1, 1 * 1 * 1);
System.out.printf("%-4d%-6d%-6d%n", 2, 2 * 2, 2 * 2 * 2);
System.out.printf("%-4d%-6d%-6d%n", 3, 3 * 3, 3 * 3 * 3);
```

`%-4d` nghĩa là căn trái trong 4 ô. Dùng `printf` để thẳng cột thay vì đếm dấu cách bằng tay.

**1.4–1.5. Chu vi và diện tích hình tròn (r = 5,5 cm) và hình chữ nhật (4,5 × 7,9 cm).**

```java
System.out.println("Chu vi tròn: " + 2 * Math.PI * 5.5);        // 34.557...
System.out.println("Diện tích tròn: " + Math.PI * 5.5 * 5.5);   // 95.033...
System.out.println("Chu vi CN: " + 2 * (4.5 + 7.9));            // 24.8
System.out.printf("Diện tích CN: %.2f%n", 4.5 * 7.9);           // 35.55
```

Dùng `Math.PI` thay cho `3.14`. In thẳng `4.5 * 7.9` sẽ ra `35.550000000000004`, vì số thực nhị phân không biểu diễn chính xác được 0,1. Muốn hiển thị đẹp thì dùng `%.2f`.

**1.6. Tổng 1 + 2 + … + 1 000 000.** Không được dùng vòng lặp thì dùng công thức Gauss `n(n+1)/2`:

```java
System.out.println(1_000_000L * (1_000_000L + 1) / 2); // 500000500000
System.out.println(1_000_000 * (1_000_000 + 1) / 2);   // -363189984 do tràn int!
```

Đây là bài học về **tràn số**: nhân hai `int` cho ra `int`, và kết quả bị quay vòng mà không báo lỗi gì. Chỉ cần một toán hạng là `long` thì cả phép tính được làm bằng `long`.

**1.7. Vận động viên chạy 14 km trong 45 phút 30 giây, tính tốc độ theo dặm/giờ (1 dặm = 1,6 km).**

```java
System.out.println((14 / 1.6) / ((45 * 60 + 30) / 3600.0)); // ≈ 11.54 mph
```

**1.8. Chạy 24 dặm trong 1 giờ 40 phút 35 giây, tính km/giờ.**

```java
System.out.println((24 * 1.6) / ((1 * 3600 + 40 * 60 + 35) / 3600.0)); // ≈ 22.91 km/h
```

Chú ý `3600.0`: nếu viết `3600`, phép chia giây cho 3600 sẽ là chia nguyên và ra 0 hoặc 1.

**1.9. Dự báo dân số 5 năm tới.** Giả định cứ 7 giây có một ca sinh, 13 giây có một người mất, 45 giây có một người nhập cư; dân số hiện tại 312 032 486; một năm 365 ngày.

```java
// số giây một năm = 365 * 24 * 60 * 60 = 31_536_000
System.out.println(312_032_486L + 31_536_000L * 1 / 7 - 31_536_000L * 1 / 13 + 31_536_000L * 1 / 45);
System.out.println(312_032_486L + 31_536_000L * 2 / 7 - 31_536_000L * 2 / 13 + 31_536_000L * 2 / 45);
// ... lặp lại với 3, 4, 5 năm. Kết quả năm 1 là 314812582, năm 5 là 325932970
```

Mỗi năm tính từ *tổng số giây*. Nếu lấy kết quả một năm rồi nhân 5 thì sai số do chia nguyên sẽ cộng dồn.

**1.10. Giải hệ 2×2 bằng quy tắc Cramer.** Với hệ `ax + by = e`, `cx + dy = f`, khi `ad − bc ≠ 0` thì `x = (ed − bf)/(ad − bc)` và `y = (af − ec)/(ad − bc)`. Mình tự chọn hệ `2x + 3y = 8`, `5x − y = 3`:

```java
System.out.println("x = " + (8.0 * -1 - 3 * 3) / (2 * -1 - 3 * 5));  // 1.0
System.out.println("y = " + (2.0 * 3 - 5 * 8) / (2 * -1 - 3 * 5));   // 2.0
```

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

**2.6. Đổi thập phân ↔ nhị phân.** Dùng đúng thuật toán "chia 2 lấy dư" và "nhân 2 cộng bit" ở phần lý thuyết:

```java
static String toBinary(int n) {
    if (n == 0) return "0";
    StringBuilder sb = new StringBuilder();
    while (n > 0) { sb.append(n % 2); n /= 2; }
    return sb.reverse().toString();
}

static int fromBinary(String bits) {
    int result = 0;
    for (char c : bits.toCharArray()) {
        if (c != '0' && c != '1') throw new IllegalArgumentException("Không phải bit: " + c);
        result = result * 2 + (c - '0');
    }
    return result;
}
```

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

Tiền dùng `BigDecimal`. Mọi giá trị đều đọc bằng `nextLine()` rồi tự parse, để tránh lỗi trộn `nextInt` với `nextLine` (giải thích ở [phần 2](/posts/java-co-ban-phan-2)).

### Nhóm 3: toán tử và điều kiện

**3.1. Khai báo một `String` rồi in ra:** `String course = "Backend"; System.out.println(course);`.

**3.2. Một số nguyên là chẵn hay lẻ, âm hay dương; mỗi kết luận in trên một dòng.**

```java
static String describeNumber(int n) {
    String parity = n % 2 == 0 ? "chẵn" : "lẻ";    // dùng n % 2 != 0 cho lẻ; n % 2 == 1 sai với số âm
    String sign = n > 0 ? "dương" : n < 0 ? "âm" : "bằng 0";
    return parity + "\n" + sign;
}
```

Bẫy: `-7 % 2 == -1` chứ không phải `1`, nên kiểm tra lẻ bằng `n % 2 == 1` sẽ sai với số âm.

**3.3. Tổng, hiệu, tích, thương của hai số nguyên; phép chia phải ép kiểu và kiểm tra mẫu khác 0.**

```java
static void arithmetic(int a, int b) {
    System.out.println("Tổng: " + ((long) a + b));     // ép long để tránh tràn
    System.out.println("Hiệu: " + ((long) a - b));
    System.out.println("Tích: " + ((long) a * b));
    if (b == 0) {
        System.out.println("Không chia được cho 0");
    } else {
        System.out.println("Thương: " + (double) a / b);   // ép trước khi chia
    }
}
```

`(double) a / b` khác với `(double) (a / b)`. Cách thứ hai chia nguyên xong rồi mới ép, nên vẫn mất phần lẻ.

**3.4. So sánh hai số:** `Integer.compare(a, b)` trả về số âm, 0 hoặc số dương; sau đó dùng `if/else if/else` để in "a lớn hơn", "b lớn hơn" hoặc "bằng nhau".

**3.5. Chu vi và diện tích hình chữ nhật cạnh a, b:** `2 * (a + b)` và `a * b`. Nên kiểm tra `a > 0 && b > 0` trước.

**3.6. Ba số thực có tạo thành tam giác không (in YES/NO).**

```java
static boolean isTriangle(double a, double b, double c) {
    return a > 0 && b > 0 && c > 0 && a + b > c && a + c > b && b + c > a;
}
System.out.println(isTriangle(3, 4, 5) ? "YES" : "NO");
```

## Câu hỏi phỏng vấn

### Junior

:::interview[JDK, JRE và JVM khác nhau thế nào?]{level=junior}
JVM là máy ảo chạy bytecode. JRE gồm JVM và thư viện chuẩn, đủ để chạy ứng dụng. JDK gồm JRE và các công cụ phát triển (`javac`, `jar`, `jshell`, `jcmd`...). Lập trình viên cài JDK; server production chỉ cần runtime, có thể tự đóng gói bằng `jlink`.
:::

:::interview[Vì sao Java được gọi là "write once, run anywhere"?]{level=junior}
`javac` dịch code ra bytecode không phụ thuộc nền tảng. Mỗi hệ điều hành và kiến trúc CPU có JVM riêng để chạy bytecode đó. Chỉ cần đóng gói một lần (file JAR), chạy được trên mọi máy có JVM tương thích.
:::

:::interview[Java có 8 kiểu nguyên thuỷ nào? String có phải kiểu nguyên thuỷ không?]{level=junior}
`byte, short, int, long, float, double, char, boolean`. `String` là class (kiểu tham chiếu) và bất biến; được compiler hỗ trợ literal `"..."` và toán tử `+`.
:::

:::interview[`7 / 2`, `7 % -2`, `-7 / 2` lần lượt bằng bao nhiêu?]{level=junior}
`3`, `1`, `-3`. Chia nguyên cắt về phía 0, dấu của phần dư theo số bị chia. Muốn chia lấy dư luôn không âm thì dùng `Math.floorMod`.
:::

:::interview[`a++` và `++a` khác nhau thế nào?]{level=junior}
Cả hai đều tăng `a` thêm 1. `a++` trả về giá trị *trước* khi tăng, `++a` trả về giá trị *sau* khi tăng. Chỉ khác nhau khi được dùng bên trong một biểu thức lớn hơn, ví dụ `b = a++`.
:::

### Mid

:::interview[Ép kiểu ngầm định và tường minh khác nhau thế nào? Cho ví dụ mất dữ liệu.]{level=mid}
Ngầm định là đi từ kiểu hẹp sang kiểu rộng, compiler tự làm. Tường minh là đi từ rộng sang hẹp, phải viết `(type)`. Ví dụ `(byte) 200 == -56` (chỉ giữ 8 bit thấp), `(int) 3.99 == 3` (cắt phần lẻ). Ngay cả chuyển ngầm `long → float` cũng có thể mất độ chính xác.
:::

:::interview[Vì sao `0.1 + 0.2 != 0.3`? Tính tiền thì làm thế nào?]{level=mid}
`double` lưu dạng nhị phân theo IEEE 754, và 0,1 không biểu diễn chính xác được ở hệ 2. Tính tiền thì dùng `BigDecimal` (tạo từ `String`, chỉ rõ `RoundingMode`) hoặc lưu số nguyên theo đơn vị nhỏ nhất (cent, đồng) bằng `long`.
:::

:::interview[`Integer a = 128, b = 128; a == b` cho kết quả gì? Vì sao?]{level=mid}
`false`. Autoboxing gọi `Integer.valueOf`, hàm này chỉ cache các giá trị từ -128 tới 127. 128 tạo ra hai object khác nhau, mà `==` so sánh địa chỉ. Luôn dùng `equals` (hoặc `Objects.equals`) để so sánh wrapper.
:::

:::interview[Switch expression (Java 14+) hơn switch cổ điển ở đâu?]{level=mid}
Không bị lọt case (fall-through), trả về được giá trị, gộp nhiều nhãn bằng dấu phẩy, compiler kiểm tra đủ trường hợp với enum và sealed type. Từ Java 21 còn có pattern matching và điều kiện `when`.
:::

:::interview[`short s = 1; s = s + 1;` có biên dịch được không? `s += 1` thì sao?]{level=mid}
`s = s + 1` không biên dịch được, vì `s + 1` là `int` và không tự thu hẹp về `short`. `s += 1` thì được, vì toán tử gán kép có ép kiểu ngầm về kiểu của vế trái.
:::

### Senior

:::interview[Tràn số nguyên có ném exception không? Phòng tránh thế nào trong code production?]{level=senior}
Không. Số được lưu theo bù hai nên tràn là quay vòng âm thầm (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`). Cách phòng: dùng `Math.addExact`, `multiplyExact`, `toIntExact` để ném `ArithmeticException`; dùng `long` cho tiền, bộ đếm, timestamp; dùng `BigInteger` khi không biết trước giới hạn. Một bug kinh điển là tính trung điểm `(lo + hi) / 2` trong binary search bị tràn; nên viết `lo + (hi - lo) / 2` hoặc `(lo + hi) >>> 1`.
:::

:::interview[JIT là gì và ảnh hưởng thế nào tới benchmark hoặc lúc mới khởi động service?]{level=senior}
JVM thông dịch bytecode trước, đếm số lần mỗi method chạy, rồi biên dịch các method nóng ra mã máy (C1 nhanh, C2 tối ưu sâu hơn, kết hợp inlining và escape analysis). Vì vậy vài giây đầu service chậm hơn hẳn. Benchmark phải có pha warm-up (dùng JMH), deploy nên có readiness probe hoặc warm-up traffic. Muốn khởi động nhanh hơn có thể dùng CDS/AppCDS, GraalVM native image, hoặc CRaC.
:::

:::interview[`count++` trên biến dùng chung giữa nhiều thread có an toàn không?]{level=senior}
Không. Đó là ba bước đọc, cộng, ghi; các thread chen vào giữa nhau sẽ làm mất bớt lượt cộng (race condition). `volatile` chỉ đảm bảo mọi thread thấy giá trị mới nhất, không làm phép cộng thành atomic. Dùng `AtomicInteger.incrementAndGet()`, `LongAdder` (khi nhiều thread cùng ghi), hoặc `synchronized`.
:::

:::interview[Một chuỗi `if/else` hoặc `switch` theo "loại" cứ dài thêm theo thời gian. Bạn refactor thế nào?]{level=senior}
Tuỳ trường hợp: chuyển sang đa hình (mỗi loại là một class cài đặt cùng interface, đúng nguyên tắc Open/Closed); dùng `Map<Type, Handler>` hoặc Strategy được Spring inject dưới dạng `List<Handler>`; dùng sealed interface kết hợp switch pattern matching để compiler buộc xử lý đủ trường hợp. Cách nào cũng nhằm để khi thêm loại mới thì không phải sửa code cũ.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| bytecode | /ˈbaɪtkoʊd/ | mã trung gian mà JVM chạy | "javac compiles source code into platform-independent bytecode." |
| just-in-time compilation | /ˌdʒʌst ɪn ˈtaɪm/ | biên dịch lúc chạy (JIT) | "The JIT compiles hot methods into native code at runtime." |
| primitive type | /ˈprɪmətɪv/ | kiểu nguyên thuỷ | "Java has eight primitive types, and String is not one of them." |
| reference type | /ˈrefərəns/ | kiểu tham chiếu | "A reference type variable holds a pointer to an object on the heap." |
| widening / narrowing conversion | /ˈwaɪdnɪŋ/ /ˈnæroʊɪŋ/ | ép kiểu mở rộng / thu hẹp | "Narrowing conversions require an explicit cast and may lose data." |
| overflow | /ˈoʊvərfloʊ/ | tràn số | "Integer overflow wraps around silently, so I use Math.addExact." |
| precision | /prɪˈsɪʒn/ | độ chính xác | "Floating-point types lose precision, so money should use BigDecimal." |
| two's complement | /tuːz ˈkɑːmplɪmənt/ | bù hai | "Negative integers are stored in two's complement." |
| short-circuit evaluation | /ʃɔːrt ˈsɜːrkɪt/ | đánh giá ngắn mạch | "&& uses short-circuit evaluation, which prevents a null pointer exception." |
| operator precedence | /ˈpresɪdəns/ | thứ tự ưu tiên toán tử | "When precedence is unclear, I add parentheses for readability." |
| fall-through | /ˈfɔːl θruː/ | lọt case trong switch | "A missing break causes fall-through in a classic switch." |
| exhaustive | /ɪɡˈzɔːstɪv/ | đầy đủ mọi trường hợp | "Switch expressions over sealed types must be exhaustive." |
| type inference | /ˈɪnfərəns/ | suy luận kiểu | "var relies on local type inference; it is still statically typed." |
| autoboxing | /ˈɔːtoʊbɑːksɪŋ/ | tự động đóng gói primitive thành wrapper | "Autoboxing can hide a NullPointerException when a wrapper is null." |
| guard clause | /ɡɑːrd klɔːz/ | điều kiện thoát sớm | "I prefer guard clauses to deeply nested if statements." |
| runtime exception | /ˈrʌntaɪm/ | lỗi xảy ra lúc chạy | "Dividing an int by zero throws a runtime exception." |
| long-term support (LTS) | | bản hỗ trợ dài hạn | "We upgraded from Java 17 to the Java 21 LTS release." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
