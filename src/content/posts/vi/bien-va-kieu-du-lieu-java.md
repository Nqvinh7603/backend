---
title: "Java cơ bản: biến, kiểu dữ liệu và ép kiểu"
description: "Vì sao số trong máy tính sai mà không báo lỗi: tràn số, làm tròn, ép kiểu mất dữ liệu, null khi unboxing; cách chọn kiểu cho tiền, id, bộ đếm và mã; 8 kiểu nguyên thuỷ, primitive và reference, wrapper; cách duyệt code AI viết có đụng tới số."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [primitive-types, type-casting, wrapper-classes, autoboxing, integer-overflow]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · **3. Biến và kiểu dữ liệu** · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  V["Giá trị"] --> B{"Vừa hộp?"}
  B -->|"vừa"| OK["Đúng"]
  B -->|"số nguyên lớn quá"| W["Quấn vòng thành âm"]
  B -->|"số lẻ"| R["Làm tròn"]
  B -->|"ép xuống hộp nhỏ"| T["Cắt bớt"]
```

- Mỗi kiểu số là hộp có số bit cố định; giá trị không vừa thì bị quấn, làm tròn hoặc cắt, không báo lỗi.
- `int` chỉ tới ±2,1 tỷ: bộ đếm, tổng tiền, id lớn dùng `long`; cần báo lỗi khi tràn thì `Math.addExact`.
- `double` là số nhị phân gần đúng: `0.1 + 0.2` ra `0.30000000000000004`; tiền dùng `BigDecimal` hoặc `long` theo đơn vị nhỏ nhất.
- Biến primitive chứa luôn giá trị; biến reference chứa địa chỉ object, và có thể là `null`.
- Unboxing một `Integer` `null` ném `NullPointerException`; mã có số 0 ở đầu (mã bưu chính, tháng `08`) lưu bằng `String`.

**Đọc tiếp nếu:** bạn sắp lưu tiền, id hay bộ đếm, hoặc duyệt code AI viết có `double`, `(int)` hay `Integer`.
:::

::::sheet
### Tám kiểu nguyên thuỷ
**Biến** là tên gắn với một vùng nhớ; **kiểu** quyết định vùng nhớ lớn bao nhiêu. Java có 8 kiểu nguyên thuỷ; `String` là class, không phải primitive.

| Kiểu | Kích thước | Ghi nhớ |
| --- | --- | --- |
| `int` | 32 bit | khoảng ±2,1 tỷ |
| `long` | 64 bit | khoảng ±9,2 × 10¹⁸, hậu tố `L` |
| `double` | 64 bit | 15–16 chữ số có nghĩa |
| `char` | 16 bit | một đơn vị UTF-16 |

### Primitive và reference
Biến primitive cục bộ chứa **luôn giá trị** trên stack; biến reference chỉ chứa **địa chỉ** của object trên heap.

```mermaid
flowchart LR
  subgraph Stack
    a["int age = 30"]
    s["String name = ref"]
  end
  subgraph Heap
    o["String object 'Vinh'"]
  end
  s --> o
```

### Wrapper và boxing
Mỗi primitive có một **wrapper** (`int → Integer`) để dùng với collection và biểu diễn `null`. Compiler tự đổi qua lại (**autoboxing**).

```java
Integer boxed = 42;   // Integer.valueOf(42)
int unboxed = boxed;  // boxed.intValue()
Map<String, Integer> stock = new HashMap<>();
int q = stock.get("x");          // NPE
int ok = stock.getOrDefault("x", 0);
```

### Ép kiểu
Hẹp sang rộng thì tự động (**widening**); rộng sang hẹp phải viết `(kiểu)` (**narrowing**) và mất dữ liệu không cảnh báo.

| Biểu thức | Kết quả |
| --- | --- |
| `(int) 3.99` | 3, cắt phần lẻ |
| `(byte) 200` | -56, quấn vòng |
| `float f = 123_456_789_123L` | lệch giá trị |
| `Math.toIntExact(5_000_000_000L)` | ném `ArithmeticException` |

### Ký tự cũng là số
`char` là số nguyên không dấu 16 bit, cộng trừ được như số. ASCII chỉ là 128 mã đầu.

- `'7' - '0'` ra 7; `'a' - 'A'` ra 32
- `'A' + 'B'` in 131, không phải `AB`
- `c += 1` được; `c = c + 1` lỗi biên dịch
- `010` là 8: số 0 đầu là hệ bát phân

### Ghi nhớ
- Biến cục bộ không có giá trị mặc định; field và mảng thì có.
- `boolean` không phải 1 bit; JVM không quy định kích thước.
- `var` vẫn là kiểu tĩnh, compiler suy ra lúc biên dịch.
- Tiền dùng `BigDecimal` hoặc `long` theo đơn vị nhỏ nhất.
### Điểm phỏng vấn
- Vì sao `0.1 + 0.2 != 0.3`? → `double` nhị phân, 0,1 không biểu diễn chính xác.
- Tràn số có ném exception? → Không, quay vòng; dùng `Math.addExact`.
- Vì sao không có `List<int>`? → Type erasure về `Object`; boxing tốn bộ nhớ gấp 4–5 lần.
### Lỗi thường gặp
- Unboxing wrapper `null`, ví dụ `int q = map.get("x")`: NPE.
- Ép `long` xuống `int` bằng `(int)`, mất dữ liệu âm thầm.
- Lưu mã bưu chính, mã chi nhánh bằng số: mất số 0 đầu.
::::

## 1. Vấn đề thật

Bộ đếm lượt xem kiểu `int` chạy tốt hai năm, rồi một sáng dashboard hiện `-2147483648`. Cùng tuần, báo cáo cộng mười đơn 0,1 triệu bằng `double` ra `0.9999999999999999`, và một id `long` 5.000.000.123 ép về `int` thành 705.032.827, id của người khác. Không dòng nào ném exception.

## 2. Vì sao số sai mà không báo lỗi

**Ý chính:** số nằm trong hộp có số bit cố định; giá trị không vừa thì bị biến đổi, và phần lớn ngôn ngữ làm việc đó âm thầm.

```mermaid
flowchart TD
  N["Số cần lưu"] --> I["Số nguyên: 32 hay 64 bit"]
  N --> F["Số thực: nhị phân dấu phẩy động"]
  I --> O["Vượt max: quấn vòng<br/>MAX + 1 = MIN"]
  I --> C["Ép xuống ít bit hơn:<br/>chỉ giữ bit thấp"]
  F --> P["0,1 không biểu diễn chính xác:<br/>sai số cộng dồn"]
```

| Hiện tượng | Ví dụ Java | Cũng gặp ở |
| --- | --- | --- |
| **Tràn số** (overflow) | `Integer.MAX_VALUE + 1` ra `-2147483648` | Go, C#: quấn vòng; PostgreSQL thì ngược lại, báo lỗi khi vượt `integer` |
| **Sai số dấu phẩy động** | `0.1 + 0.2` ra `0.30000000000000004` | JavaScript, Python, cột `real`/`double precision` của PostgreSQL |
| **Ép kiểu thu hẹp** (narrowing) | `(int) 5_000_000_123L` ra `705032827` | Go `int32(x)`, C `(int)` |
| **Null thay cho số** | `int q = map.get("x")` ném NPE | Kotlin `!!`, cột nullable trong SQL |

Bẫy backend hay gặp: số trong JavaScript là `double`, nên id lớn hơn 2⁵³ − 1 (`9007199254740991`) gửi qua JSON bị làm tròn ở frontend.

## 3. Mô hình tư duy

**Ý chính:** chọn kiểu là trả lời bốn câu: giá trị lớn tới đâu, có cần chính xác tuyệt đối, có thể vắng mặt không, có bao giờ đem cộng trừ không.

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `int` | chỉ số mảng, số lượng trong một đơn, tuổi | bộ đếm sống lâu, tổng tiền, id tăng dần của bảng lớn |
| `long` | id, timestamp mili giây, bộ đếm, tiền theo đơn vị nhỏ nhất (đồng, cent) | cần phần lẻ không cố định (lãi suất, tỉ giá) |
| `double` | đo lường, thống kê, toạ độ: sai số nhỏ chấp nhận được | tiền, số lượng phải khớp tuyệt đối |
| `BigDecimal` | tiền có phần lẻ, lãi suất, nhiều loại tiền tệ | vòng lặp nóng hàng triệu phép tính mà `long` đủ dùng |
| `Integer`, `Long` (wrapper) | collection, generics, cột nullable | biến cục bộ, bộ đếm trong vòng lặp |
| `String` | mã có số 0 ở đầu: mã bưu chính, mã chi nhánh, số điện thoại | giá trị đem đi cộng trừ, so sánh lớn nhỏ |

Giá trị nào đi qua ranh giới (JSON, database) thì kiểm kiểu ở cả hai đầu: cột `BIGINT` mà field Java là `int` thì tràn lúc đọc lên.

## 4. Trong Java

**Ý chính:** 8 kiểu nguyên thuỷ là các hộp cố định; ép thu hẹp phải viết `(kiểu)` và không cảnh báo, nên dùng các method `*Exact` khi tràn là bug.

```java
int views = Integer.MAX_VALUE;
views++;                                   // -2147483648, không exception
Math.addExact(Integer.MAX_VALUE, 1);       // ném ArithmeticException: integer overflow

long id = 5_000_000_123L;
int wrong = (int) id;                      // 705032827: chỉ giữ 32 bit thấp
int safe = Math.toIntExact(id);            // ném ArithmeticException

double sum = 0;
for (int i = 0; i < 10; i++) sum += 0.1;   // 0.9999999999999999
BigDecimal money = new BigDecimal("0.1").add(new BigDecimal("0.2")); // 0.3
long priceVnd = 199_000L * 3;              // 597000: tiền VND theo đồng

Map<String, Integer> stock = new HashMap<>();
int q = stock.getOrDefault("x", 0);        // stock.get("x") sẽ ném NPE khi unboxing
int code = 010;                            // 8: số 0 ở đầu là hệ bát phân
```

Ngôn ngữ khác: Go quấn vòng như Java và không có `addExact` (tự kiểm hoặc dùng `math/big`); C# có khối `checked { }` để ném `OverflowException`; Node.js có `BigInt` cho số nguyên lớn. Kết quả trong khối trên đã chạy trên JDK 21. Hệ nhị phân và bù hai ở bài [toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java).

::::deep[8 kiểu nguyên thuỷ: kích thước, phạm vi, giá trị mặc định]
**Biến** là tên gắn với một vùng nhớ; **kiểu** quyết định vùng nhớ lớn bao nhiêu và làm được phép toán gì. Nhớ phạm vi `int` (±2,1 tỷ) và độ chính xác `float`/`double` là đủ cho phần lớn quyết định.

| Kiểu | Kích thước | Phạm vi / độ chính xác | Mặc định (khi là field) |
| --- | --- | --- | --- |
| `byte` | 8 bit | -128 … 127 | `0` |
| `short` | 16 bit | -32 768 … 32 767 | `0` |
| `int` | 32 bit | khoảng ±2,1 tỷ (-2³¹ … 2³¹-1) | `0` |
| `long` | 64 bit | khoảng ±9,2 × 10¹⁸ | `0L` |
| `float` | 32 bit | khoảng 6–7 chữ số có nghĩa | `0.0f` |
| `double` | 64 bit | khoảng 15–16 chữ số có nghĩa | `0.0` |
| `char` | 16 bit | một đơn vị UTF-16, từ `'\u0000'` tới `'\uFFFF'` | `'\u0000'` |
| `boolean` | không quy định | `true` / `false` | `false` |

`String` là class bất biến, không phải primitive ([wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string)).

:::pitfall[Những hiểu lầm hay gặp về kiểu nguyên thuỷ]{level=junior}
- `boolean` **không phải 1 bit**: HotSpot dùng 1 byte cho mỗi phần tử `boolean[]`, trên stack lưu như `int`.
- **Biến cục bộ không có giá trị mặc định**: dùng khi chưa gán thì không biên dịch được.
- `"😀".length() == 2`: emoji cần hai `char` (cặp surrogate).
:::

- 6 kiểu số (4 nguyên, 2 thực), cộng `char` và `boolean`.
- Đặc tả JVM không quy định kích thước `boolean`.
- Giá trị mặc định chỉ có ở **field** và phần tử mảng.
- `'\u0000'` là ký tự NUL, không phải "ký tự rỗng". Java không có literal `''`.
- `float`/`double` chính xác tới 6–7 / 15 **chữ số có nghĩa** (đếm từ chữ số khác 0 đầu tiên), không phải "chữ số thập phân": `0.123456789f` thành `0.12345679`, `1234.56789f` thành `1234.5679`.
- Cặp surrogate là hai đơn vị UTF-16 ghép lại; một `char` không luôn là một ký tự người đọc thấy.
- Immutable: tạo xong không sửa được.
::::

::::deep[Primitive và reference trong bộ nhớ, và vì sao tách hai loại]
Nên đọc trước [JVM và JDK](/posts/java-co-ban) và [Hello World](/posts/hello-world-va-ba-loai-loi-java). Primitive cục bộ chứa giá trị trên stack; reference chỉ chứa *địa chỉ* object trên heap. Stack riêng cho mỗi lời gọi method, tự dọn khi method kết thúc; heap chứa object, do GC dọn.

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

Vì vậy truyền mảng vào hàm thì bị sửa, truyền `int` thì không ([vòng lặp và hàm](/posts/java-co-ban-phan-2)).

Lý do tách là hiệu năng: `int` là 4 byte nằm ngay trong biến, object cần thêm header, tham chiếu và một lần đọc bộ nhớ.

| | Primitive | Reference |
| --- | --- | --- |
| Gồm | 8 kiểu trên | `String`, `Object`, mảng (`int[]` cũng là object), `List`, `Map`, `Set`, class tự viết |
| Giá | Không method, không `null`, không dùng trực tiếp với generics | Header khoảng 12–16 byte + tham chiếu |

Header 12–16 byte là bố cục mặc định của HotSpot 64 bit tới JDK 26. **Compact object headers** giảm header xuống 8 byte: thành tính năng chính thức ở JDK 25 (bật bằng `-XX:+UseCompactObjectHeaders`, [JEP 519](https://openjdk.org/jeps/519)) và thành mặc định từ JDK 27 ([JEP 534](https://openjdk.org/jeps/534)). Dù vậy `Integer` vẫn to hơn `int` nhiều lần, nên `List<Integer>` triệu phần tử vẫn tốn hơn `int[]`.
::::

::::deep[Wrapper class, boxing, unboxing và thông báo NPE]
Mỗi primitive có class "bọc" để dùng ở nơi chỉ nhận object; compiler tự đổi qua lại. Cần wrapper khi: collection chỉ chứa object (`List<Integer>`, không có `List<int>`), cần `null` (cột nullable), cần hàm tiện ích.

```java
Integer boxed = 42;                    // autoboxing: compiler viết thành Integer.valueOf(42)
int unboxed = boxed;                   // unboxing: compiler viết thành boxed.intValue()
int parsed = Integer.parseInt("123");  // String -> int, chuỗi sai định dạng ném NumberFormatException
Integer.MAX_VALUE;                     // 2147483647
Character.isDigit('7');                // true
Boolean.parseBoolean("yes");           // false: chỉ "true" (không phân biệt hoa thường) mới là true
```

:::pitfall[Unboxing một wrapper `null` ném `NullPointerException`]{level=junior}
`Map<String, Integer> stock = new HashMap<>(); int q = stock.get("x");` ném NPE: `get` trả `null` và compiler đã chèn `.intValue()`. Sửa: `getOrDefault("x", 0)`, hoặc giữ `Integer` rồi kiểm tra `null`.
:::

- Tám cặp: `byte → Byte`, `short → Short`, `int → Integer`, `long → Long`, `float → Float`, `double → Double`, `char → Character`, `boolean → Boolean`.
- Thông báo NPE nói rõ biểu thức nào null: `Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null`. Tính năng này có từ Java 14 ([JEP 358](https://openjdk.org/jeps/358)) nhưng phải bật cờ `-XX:+ShowCodeDetailsInExceptionMessages`; bật mặc định từ Java 15.
- Vì sao không có `List<int>`: type erasure đưa tham số kiểu về `Object`; boxing tốn bộ nhớ gấp 4–5 lần.
- Cache của `Integer` và các bẫy khác của wrapper có ở [bài wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string).
::::

::::deep[Khai báo, khởi tạo, `var`, `final`]
Khai báo là xin vùng nhớ, khởi tạo là đặt giá trị; `var` để compiler suy kiểu, `final` chỉ cho gán một lần.

```java
int quantity;            // khai báo: xin một vùng nhớ cho int
quantity = 3;            // khởi tạo/gán: đặt giá trị vào vùng nhớ đó
double price = 19.99;    // khai báo và gán cùng lúc

var total = price * quantity;   // Java 10+: compiler tự suy ra kiểu double
final int MAX_ITEMS = 100;      // gán đúng một lần

long population = 8_100_000_000L;  // phải có hậu tố L, nếu không sẽ lỗi vì vượt int
float ratio = 0.75f;               // literal 0.75 mặc định là double, muốn float thì thêm f
```

Gán thứ không hợp (`"abc"` vào `int`) thì compiler báo lỗi ngay.

:::tradeoff[Khi nào nên dùng `var`]{level=junior}
`var` vẫn là kiểu tĩnh. Dùng khi vế phải rõ kiểu (`var users = new ArrayList<User>()`), tránh khi vế phải là lời gọi hàm khó đoán kiểu.
:::

`var` là suy luận kiểu cho biến cục bộ, có từ Java 10 ([JEP 286](https://openjdk.org/jeps/286)); compiler suy ra kiểu lúc biên dịch.
::::

::::deep[Đặt tên: quy tắc bắt buộc và quy ước]
Sai quy tắc thì không biên dịch; sai quy ước vẫn chạy nhưng Checkstyle, Sonar bắt.

| Loại | Quy ước | Ví dụ |
| --- | --- | --- |
| Biến, method | `camelCase` | `orderTotal`, `findById()` |
| Class, interface, record, enum | `PascalCase` | `OrderService` |
| Hằng số (`static final`) | `UPPER_SNAKE_CASE` | `MAX_RETRY` |
| Package | chữ thường, tên miền ngược | `com.vinhnq.billing` |

`snake_case` hợp lệ nhưng **không phải** quy ước Java; thường là tên cột database hoặc field JSON.

**Quy tắc bắt buộc:** chỉ gồm chữ, số, `_`, `$`; không bắt đầu bằng số; không trùng từ khoá (`if`, `class`, `new`, `int`...) hay `true`, `false`, `null`; phân biệt hoa thường (`total` khác `Total`).

- Thử đoán: `abc`, `1abc`, `ab_c`, `_abc`, `$abc`, `ab-c`, `_123`, `$123`, `if`, `$if`. Chỉ `1abc` (bắt đầu bằng số), `ab-c` (`-` là toán tử trừ) và `if` (từ khoá) sai.
- `điểm` cũng hợp lệ (chữ Unicode) nhưng đừng dùng.
- Từ Java 9, một mình `_` cũng là từ khoá, không dùng làm tên biến được. Từ Java 22, `_` có nghĩa riêng: **biến không tên** (unnamed variable), dùng cho biến bắt buộc khai báo nhưng không đọc tới, ví dụ `catch (NumberFormatException _)` ([JEP 456](https://openjdk.org/jeps/456)).
- `$if` hợp lệ vì không còn là từ khoá. Hợp lệ chưa chắc nên dùng: `$` dành cho code do công cụ sinh ra, `_123` chẳng nói lên điều gì.
::::

::::deep[Ép kiểu: widening, narrowing và các kết quả cần nhớ]
Hẹp sang rộng thì tự động (widening); rộng sang hẹp phải viết `(kiểu)` (narrowing) và mất dữ liệu không cảnh báo.

```mermaid
flowchart LR
  byte --> short --> int --> long --> float --> double
  char --> int
```

`int → float` và `long → float` tự động nhưng **có thể mất độ chính xác**: `float` chỉ có khoảng 24 bit phần định trị.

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
Ép `long` xuống `int` (id, size, thời gian) thì dùng `Math.toIntExact`. Tiền **không dùng `double`** (`0.1 + 0.2` ra `0.30000000000000004`); dùng `BigDecimal` hoặc số nguyên theo đơn vị nhỏ nhất (đồng, cent).
:::

- Vì sao `0.1 + 0.2 != 0.3`: `double` là số nhị phân, 0,1 không biểu diễn chính xác được.
- Tràn số không ném exception mà quay vòng; muốn exception thì dùng `Math.addExact`, `Math.multiplyExact`.
- Lưu mã bưu chính, mã chi nhánh bằng số thì mất số 0 đầu.
::::

::::deep[Ký tự cũng là số: ASCII, Unicode và các hệ cơ số]
`char` là số nguyên không dấu 16 bit, nên cộng trừ được như số. **ASCII** là bảng mã 7 bit (mã 0–127) từ những năm 1960:

| Ký tự | Mã (hệ 10) | Hệ 16 | Ghi chú |
| --- | --- | --- | --- |
| `'\n'` | 10 | `0x0A` | xuống dòng (LF) |
| `' '` | 32 | `0x20` | dấu cách |
| `'0'` … `'9'` | 48 … 57 | `0x30` … `0x39` | ký tự `'0'` khác số 0 |
| `'A'` … `'Z'` | 65 … 90 | `0x41` … `0x5A` | |
| `'a'` … `'z'` | 97 … 122 | `0x61` … `0x7A` | chữ thường = chữ hoa + 32 |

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

"Ép `char` sang `int` ra mã ASCII" chỉ đúng với 128 ký tự đầu.

:::pitfall[Literal số nguyên có số 0 ở đầu là hệ bát phân]{level=junior}
`int code = 010;` in ra `8`; `int month = 09;` không biên dịch được vì 8 và 9 không phải chữ số hệ 8. Giá trị kiểu "mã" (tháng `08`, mã bưu chính, mã chi nhánh) nên lưu bằng `String`.
:::

ASCII gồm chữ cái tiếng Anh, chữ số, dấu câu, ký tự điều khiển, và chỉ là 128 mã đầu của **Unicode**. Unicode gán mã (*code point*, viết dạng `U+0110` cho chữ Đ) cho hơn 150 000 ký tự của mọi hệ chữ viết.

- Java lưu chuỗi theo **UTF-16**: một `char` là một *đơn vị mã UTF-16*, chứa được ký tự từ `U+0000` tới `U+FFFF`. Ký tự ngoài khoảng đó, như emoji, cần hai `char`.
- Khi ghi file hay gửi qua mạng, chuỗi được mã hoá thành byte, thường là **UTF-8**. Trong UTF-8 ký tự ASCII vẫn chiếm đúng 1 byte, và đó là lý do UTF-8 thành chuẩn chung.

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

Hex gặp nhiều nhất trong công việc, vì một chữ số hex ứng với đúng 4 bit: màu `0xFF8800`, mã lỗi, địa chỉ bộ nhớ trong log, giá trị hash, escape `\u0041` trong chuỗi.

- Literal bắt đầu bằng `0` là hệ 8, nên `010` là 8 chứ không phải `10`. Số 0 ở đầu của "mã" có ý nghĩa, và bạn không bao giờ cộng trừ chúng.
- `(int) 'Đ'` ra 272, không có trong bảng ASCII.
- **Hình dung:** kiểu dữ liệu là loại cốc; rót sang cốc nhỏ hơn thì phần tràn mất luôn, Java không báo gì.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết code số "chạy được" với dữ liệu mẫu nhỏ; lỗi kiểu chỉ lộ ra ở giá trị biên, nên bạn kiểm biên và kiểu ở ranh giới hệ thống.

**Giao cho AI:** sinh giá trị biên để test (`0`, `-1`, `Integer.MAX_VALUE`, `2⁵³`, chuỗi `"08"`), chuyển `double` sang `BigDecimal` trong một module, giải thích stack trace dài.

**Tự kiểm trong code AI viết:**

- [ ] Không có `double`/`float` cho tiền; tìm `double price`, `double amount` trên cả repo.
- [ ] `BigDecimal` tạo từ chuỗi hoặc `BigDecimal.valueOf`, không phải `new BigDecimal(0.1)`; so sánh bằng `compareTo`, không bằng `equals`.
- [ ] Mỗi chỗ `(int)` ép từ `long` có lý do; id, size, thời gian thì dùng `Math.toIntExact`.
- [ ] Bộ đếm và tổng là `long`; kiểu field Java khớp kiểu cột (`BIGINT` ↔ `long`, `NUMERIC` ↔ `BigDecimal`).
- [ ] Không unboxing một `Integer` có thể `null` (`map.get`, cột nullable, field JSON thiếu).
- [ ] Mã có số 0 ở đầu là `String`; id lớn gửi cho frontend JavaScript là chuỗi.
- [ ] Có test với giá trị biên, không chỉ với `1`, `2`, `3`.

**Prompt mẫu:**

```text
Đoạn code dưới đây tính tổng tiền đơn hàng và lưu xuống bảng orders (cột total NUMERIC(19,2), id BIGINT).
1. Liệt kê mọi biến số, kiểu Java của nó và kiểu cột tương ứng; đánh dấu chỗ lệch.
2. Chỉ ra mọi chỗ có thể tràn số, làm tròn sai hoặc unboxing null, kèm giá trị input gây lỗi.
3. Viết test JUnit với giá trị biên: 0, số âm, Integer.MAX_VALUE, 0.1 + 0.2, giá trị null.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán về kiểu: duyệt code AI viết, chọn cách lưu tiền, đọc một sự cố tràn số.

### Bài 1: Duyệt hàm tính tiền AI viết

AI sửa hàm tính tổng giỏ hàng, mô tả PR: "Đã đổi sang BigDecimal nên tiền chính xác tuyệt đối". Test với giỏ `[100.00]` đỏ. Tìm hai lỗi.

```java
static boolean isPaidInFull(double[] prices, BigDecimal paid) {
    BigDecimal total = BigDecimal.ZERO;
    for (double p : prices) total = total.add(new BigDecimal(p));
    return total.equals(paid);   // paid = new BigDecimal("100.00")
}
```

::::deep[Lời giải Bài 1]
Hai lỗi:

1. `new BigDecimal(double)` chép nguyên sai số nhị phân: `new BigDecimal(0.1)` là `0.1000000000000000055511151231257827021181583404541015625`. Giá phải vào hệ thống dưới dạng chuỗi hoặc `BigDecimal` từ đầu; nếu buộc phải nhận `double` thì dùng `BigDecimal.valueOf(p)` (đi qua `Double.toString`, ra `0.1`).
2. `equals` của `BigDecimal` so cả **scale**: `new BigDecimal("2.0").equals(new BigDecimal("2.00"))` là `false`, còn `compareTo` trả `0`. So sánh số tiền dùng `compareTo(...) == 0`.

Test chứng minh: giỏ `[0.1, 0.2]` với `paid = new BigDecimal("0.30")` phải trả `true`. Bản sửa:

```java
static boolean isPaidInFull(List<BigDecimal> prices, BigDecimal paid) {
    BigDecimal total = prices.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    return total.compareTo(paid) == 0;
}
```

Mô tả PR "chính xác tuyệt đối" sai vì kiểu đầu vào vẫn là `double`: độ chính xác mất ngay ở chỗ giá được tạo ra.
::::

### Bài 2: Chọn cách lưu tiền

Shop bán trong nước bằng VND, năm sau mở thêm USD. AI đưa hai phương án: (A) `long amountMinor` (số đồng, số cent) kèm `String currency`; (B) `BigDecimal amount` với cột `NUMERIC(19,2)`. Chọn một cho giai đoạn hiện tại, giải thích, rồi nêu điều gì làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Cả hai đều đúng; khác nhau ở chỗ phép tính nào hay gặp.

| | (A) `long` đơn vị nhỏ nhất | (B) `BigDecimal` |
| --- | --- | --- |
| Cộng, trừ, so sánh | nhanh, không cấp phát object | chậm hơn, mỗi phép tạo object |
| Chia, phần trăm, lãi suất | phải tự làm tròn và tự giữ quy ước | `divide(x, scale, RoundingMode.HALF_UP)` rõ ràng |
| Nhiều tiền tệ | phải biết số chữ số lẻ: VND 0, USD 2, JPY 0, BHD 3 | scale theo tiền tệ, nhưng `NUMERIC(19,2)` cố định 2 chữ số lẻ |
| JSON cho JavaScript | số nguyên dưới 2⁵³ an toàn | nên gửi dạng chuỗi |

Hiện tại chỉ VND, phép tính chủ yếu là cộng: chọn (A), tên field ghi rõ đơn vị (`amountMinor`, `currency`). Lựa chọn đổi sang (B) khi có chia tỉ lệ, lãi suất, chiết khấu phần trăm nhiều bước, hoặc tỉ giá. Dù chọn gì: **không bao giờ** `double`, và làm tròn ở đúng một chỗ.
::::

### Bài 3: Đọc sự cố

Dashboard lúc 09:12: `total_views` của bài viết hot nhảy từ `2147483100` sang `-2147483196`. Log ghi `ViewCounter.increment views=-2147483196`. Cột trong database là `BIGINT`. Chẩn đoán, nêu việc làm trong 15 phút và cách sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** giá trị vượt `Integer.MAX_VALUE` (2.147.483.647) rồi quấn vòng về số âm. Database là `BIGINT` nên lỗi ở Java: field `int views` hoặc phép cộng làm trên `int` trước khi gán vào `long`.

**15 phút:** ẩn số liệu âm trên dashboard, ngừng ghi đè giá trị âm xuống database (hoặc sửa tạm `views` bằng `views - Integer.MIN_VALUE * 2L` nếu chỉ quấn một vòng), báo team.

**Sửa gốc:** đổi field và phép cộng sang `long` (`long next = Math.addExact(current, delta)` để tràn tiếp thì ném lỗi thay vì âm thầm), tăng ngay trong database (`UPDATE post SET views = views + 1 WHERE id = ?`) thay vì đọc lên, cộng, ghi lại. Thêm test với `Integer.MAX_VALUE - 1` cộng 2. Kiểm cả nơi đọc: DTO trả cho frontend phải là `long`.
::::

::::deep[Bài luyện cú pháp 2.1–2.5 và lời giải]
Code đã chạy thử trên JDK 21.

- **2.1.** Giải `ax + b = 0`; nhớ xét `a = 0`.
- **2.2.** Đổi inch sang cm (1 inch = 2,54 cm).
- **2.3.** Đổi độ C ↔ F: `C 40` ra `104`, `F 10` ra `-12.2`.
- **2.4.** Đổi phút sang năm, ngày, giờ, phút (năm = 365 ngày): 71 phút ra `0 năm, 0 ngày, 1 giờ, 11 phút`.
- **2.5.** Tính giai thừa n!.

**2.1.**

```java
static String solveLinear(double a, double b) {
    if (a == 0) return b == 0 ? "Vô số nghiệm" : "Vô nghiệm";
    return "x = " + (-b / a);
}
```

**2.2.** `return inch * 2.54;`.

**2.3.**

```java
static double convertTemperature(char unit, double value) {
    return switch (Character.toUpperCase(unit)) {
        case 'C' -> value * 9 / 5 + 32;
        case 'F' -> (value - 32) * 5 / 9;
        default -> throw new IllegalArgumentException("Đơn vị phải là C hoặc F: " + unit);
    };
}
```

**2.4.**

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

Mẫu chung: `/` lấy phần nguyên của đơn vị lớn, `%` lấy phần còn lại. Code thực tế thì dùng `java.time.Duration.ofMinutes(n)`, có sẵn `toDaysPart()`, `toHoursPart()`.

**2.5.**

```java
static long factorial(int n) {
    if (n < 0 || n > 20) throw new IllegalArgumentException("n phải trong [0, 20]");
    long result = 1;
    for (int i = 2; i <= n; i++) result *= i;
    return result;
}
```

`21!` đã vượt `long`. Cần số lớn hơn thì dùng `BigInteger`.
::::

::::deep[Bài luyện cú pháp 2.7–2.11 và lời giải]
- **2.7.** Đổi số nguyên dương nhỏ hơn 1000 sang số La Mã.
- **2.8.** Ba số có là ba cạnh tam giác không; nếu có thì loại gì, chu vi, diện tích.
- **2.9.** Kiểm tra số hoàn thiện (bằng tổng các ước thực sự, ví dụ 6 = 1 + 2 + 3).
- **2.10.** Giải phương trình bậc hai `ax² + bx + c = 0`.
- **2.11.** Rút tiền với ít tờ nhất từ các mệnh giá 500, 200, 100, 20, 10, 5, 2, 1.

**2.7.** Tham lam trên bảng giá trị có sẵn cả các cặp trừ như 900 (CM) và 4 (IV):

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

**2.8.** Diện tích theo công thức Heron. So sánh số thực bằng sai số `eps`, không dùng `==`.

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

**2.9.** Chỉ duyệt tới √n, mỗi lần tìm được ước `d` thì cộng luôn cả `n/d`:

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

O(√n) thay vì O(n). Với n cỡ 10¹², đó là 10⁶ so với 10¹² phép tính.

**2.10.**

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

**2.11.**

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
Tham lam (lấy tối đa tờ lớn nhất trước) tối ưu với bộ 500, 200, 100, 20, 10, 5, 2, 1 vì đây là hệ mệnh giá "chuẩn" (canonical). Với {1, 3, 4} và số tiền 6, tham lam cho 4+1+1 (3 tờ), tối ưu là 3+3 (2 tờ): phải dùng quy hoạch động.
:::
::::

::::deep[Bài luyện 2.12 (lên đơn hàng) và lời giải]
**2.12. Lên đơn hàng**: nhập tên, giá, số lượng của 3 sản phẩm, tính giá trung bình và tổng tiền. Tiền dùng `BigDecimal`; đọc mọi giá trị bằng `nextLine()` rồi tự parse để tránh lỗi trộn `nextInt` với `nextLine`.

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
::::

::::deep[Lab 01: nhập từ bàn phím và in kết quả, lời giải và nhận xét]
Đề:

1. Nhập tên và điểm trung bình của một sinh viên, in ra dạng `"Eric" có điểm = 9.6`.
2. Nhập hai cạnh hình chữ nhật, in chu vi, diện tích và cạnh ngắn hơn.
3. Nhập cạnh khối lập phương, in thể tích.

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

- Đề gợi ý `Math.pow(canh, 3)`. Đúng, nhưng `pow` là hàm tổng quát cho số mũ thực, chậm hơn và luôn trả `double`. Với số mũ nguyên nhỏ, `edge * edge * edge` rõ và chính xác hơn.
- `Locale.ROOT` giữ dấu chấm thập phân. Không có nó, máy đặt locale tiếng Việt sẽ in `9,6`.
- Senior sẽ làm thêm:
  - tách phần tính toán (thuần, không I/O) ra để viết unit test;
  - dùng `BigDecimal` nếu điểm cần làm tròn theo quy chế;
  - luôn kiểm tra khoảng giá trị của input người dùng thay vì tin họ nhập đúng.
::::

## Ghi nhớ

- [ ] Giải thích được ba cách một con số sai âm thầm: tràn số, sai số dấu phẩy động, ép kiểu thu hẹp.
- [ ] Chọn đúng `int`, `long`, `double`, `BigDecimal`, `String` cho bộ đếm, id, tiền và mã.
- [ ] Biết `Math.addExact`, `Math.toIntExact` biến tràn số âm thầm thành exception.
- [ ] Phân biệt primitive (chứa giá trị) và reference (chứa địa chỉ, có thể `null`); biết unboxing `null` ném NPE.
- [ ] Kiểm kiểu ở ranh giới: Java ↔ cột database ↔ JSON cho JavaScript.
- [ ] Duyệt code số AI viết theo checklist ở mục 5 và đòi test với giá trị biên.

Tham khảo (kiểm tháng 11/2026): [JEP 358 Helpful NPE](https://openjdk.org/jeps/358), [JDK 15 release notes](https://www.oracle.com/java/technologies/javase/15-relnote-issues.html), [JEP 286 `var`](https://openjdk.org/jeps/286), [JEP 456 biến không tên](https://openjdk.org/jeps/456), [JEP 519](https://openjdk.org/jeps/519) và [JEP 534](https://openjdk.org/jeps/534) compact object headers, [Go spec: integer overflow](https://go.dev/ref/spec#Integer_overflow), [PostgreSQL numeric types](https://www.postgresql.org/docs/current/datatype-numeric.html).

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
| code point | /koʊd pɔɪnt/ | mã số Unicode của một ký tự | "An emoji is one code point but two chars in Java." |
| character encoding | /ˈkærəktər ɪnˈkoʊdɪŋ/ | bảng mã, cách đổi ký tự thành byte | "Always pass the character encoding explicitly, usually UTF-8." |
| significant digits | /sɪɡˈnɪfɪkənt/ | chữ số có nghĩa | "A float keeps about seven significant digits, not seven decimal places." |
