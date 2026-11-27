---
title: "Java cơ bản: toán tử, rẽ nhánh và vì sao máy không tính như trên giấy"
description: "Vì sao phép tính trong máy tràn số, chia mất phần lẻ và `==` so nhầm định danh; cách chọn if, switch hay đa hình; cách duyệt số học và rẽ nhánh trong code AI viết. Kèm bit, bù hai, switch expression và pattern matching."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [operators, short-circuit, switch-expression, pattern-matching, conditionals]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · **4. Toán tử và rẽ nhánh** · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  P["Số trên giấy"] --> M["Số trong máy:<br/>32 hoặc 64 bit, tham chiếu"]
  M --> O["Tràn thì quay vòng"]
  M --> D["Chia nguyên cắt phần lẻ"]
  M --> E["== so định danh object"]
```

- Số nguyên trong máy có độ rộng cố định: `int` 32 bit, `Integer.MAX_VALUE + 1` quay về `MIN_VALUE`, không báo lỗi.
- Chia nguyên cắt về phía 0, `%` mang dấu số bị chia (`-7 % 2 == -1`); cần không âm thì `Math.floorMod`.
- `==` trên object hỏi "cùng một object?": `Integer` 128 `==` 128 là `false`; so giá trị bằng `equals`.
- `&&`, `||` ngắn mạch; `a++` trả giá trị cũ, `x = x++` giữ nguyên `x`, `count++` không atomic.
- `if` cho điều kiện bất kỳ, switch expression cho tập giá trị đóng; nhánh theo "loại" dài mãi thì dùng đa hình.

**Đọc tiếp nếu:** bạn từng thấy số âm ở chỗ không thể âm, hoặc sắp duyệt code AI viết có `%`, `==` hay `switch`.
:::

::::sheet
### Chia nguyên và số dư
Toán tử chạy trên kiểu cụ thể, không phải số trên giấy. Chia số nguyên **cắt về phía 0**; `%` mang dấu số bị chia.

```java
17 / 5;                 // 3
-17 / 5;                // -3, cắt về phía 0
-17 % 5;                // -2, dấu theo số bị chia
Math.floorMod(-17, 5);  // 3, số dư không âm
```

### So sánh và ngắn mạch
`==` trên object so **địa chỉ**, không so nội dung. `&&`/`||` **ngắn mạch**: vế phải chỉ chạy khi cần.

- `Integer` 127 `==` 127 là `true` nhờ cache
- `Integer` 128 `==` 128 là `false`
- So wrapper, `String` luôn bằng `equals`
- `user != null && user.isActive()` an toàn

### Tăng giảm và tràn số
`a++` trả giá trị cũ, `++a` trả giá trị mới. `int` có 32 bit lưu theo **bù hai**, tràn thì quay vòng không báo lỗi.

| Biểu thức | Kết quả |
| --- | --- |
| `x = x++` | `x` giữ nguyên |
| `Integer.MAX_VALUE + 1` | `MIN_VALUE` |
| `~5` | `-6`, vì `~x == -x - 1` |

### if, ba ngôi hay switch
`if` cho điều kiện bất kỳ, kể cả khoảng giá trị. **Switch expression** (Java 14+) so khớp giá trị cụ thể, không lọt case, compiler kiểm đủ trường hợp.

```mermaid
flowchart TD
  A{"Rẽ nhánh theo gì?"} -->|"Khoảng, điều kiện"| B["if / else if"]
  A -->|"Giá trị cụ thể"| C["switch expression"]
  A -->|"Kiểu, Java 21"| D["pattern switch"]
  A -->|"Loại, dài mãi"| E["Đa hình"]
```

### Switch hiện đại
Mũi tên không cần `break` và trả về giá trị; Java 21 cho switch trên kiểu kèm `when`.

```java
String name = switch (day) {
  case 1 -> "Chủ nhật";
  case 2, 3, 4, 5, 6, 7 -> "Thứ " + day;
  default -> throw new IllegalArgumentException();
};
```

### Ghi nhớ
- `%` mang dấu số bị chia; cần không âm thì `floorMod`.
- `s += 1` có ép kiểu ngầm; `s = s + 1` với `short` lỗi.
- `long`, `double`, `boolean` không dùng được ở switch cổ điển.
- Chuỗi nhánh theo "loại" dài ra: chuyển sang đa hình.
### Điểm phỏng vấn
- `Integer a = 128, b = 128; a == b`? → `false`, ngoài vùng cache -128..127.
- `count++` nhiều thread có an toàn không? → Không, đọc-cộng-ghi; dùng `AtomicInteger`.
- Switch expression hơn cổ điển ở đâu? → Không lọt case, trả giá trị, kiểm đủ.
### Lỗi thường gặp
- Quên `break` ở switch cổ điển, code lọt xuống case dưới.
- `flag ? 1 : nullableInteger` unboxing `null` ném `NullPointerException`.
- `score < 0 || score > 10` để lọt `NaN`.
::::

## 1. Vấn đề thật

Session "ghi nhớ 30 ngày" tính hạn bằng `30 * 24 * 60 * 60 * 1000`. Kết quả là -1.702.967.296 ms: mọi session hết hạn ngay lúc tạo. Test chỉ thử 1 ngày (86.400.000 ms, vừa trong `int`) nên vẫn xanh.

## 2. Vì sao máy không tính như trên giấy

**Ý chính:** toán tử chạy trên kiểu có độ rộng cố định và trên tham chiếu. Kết quả lệch toán học ở ba chỗ: tràn số, chia nguyên, so định danh thay vì giá trị.

```mermaid
flowchart TD
  X["Biểu thức a op b"] --> T{"Kiểu của a, b"}
  T -->|"int, long"| W["Độ rộng cố định:<br/>tràn thì quay vòng"]
  T -->|"int chia int"| D["Kết quả là int:<br/>cắt phần lẻ về phía 0"]
  T -->|"object"| R["== hỏi cùng một hộp,<br/>không hỏi cùng nội dung"]
```

| Chỗ lệch | Trong Java | Ở nơi khác |
| --- | --- | --- |
| **Tràn số** (overflow) | `int` lưu theo **bù hai**; tràn quay vòng, không ném lỗi | Go, C# cũng quay vòng; Rust bản debug thì panic; Python không giới hạn |
| **Chia nguyên, số dư** | `-7 / 2 == -3`, `-7 % 2 == -1` | Go, C#, JavaScript giống Java; Python làm tròn xuống: `-7 % 2 == 1` |
| **Định danh và giá trị** | `==` trên object so địa chỉ | JavaScript `{} === {}` là `false`; Python có `is` và `==`; SQL `NULL = NULL` không ra `true` |

Thêm hai chỗ: `&&` bỏ qua vế phải khi vế trái đã đủ, `a++` trả giá trị trước khi tăng; và theo IEEE 754, mọi so sánh với `NaN` đều `false`.

## 3. Mô hình tư duy

**Ý chính:** trước phép tính, hỏi "có vừa kiểu không, có âm được không, đang so giá trị hay định danh". Trước rẽ nhánh, hỏi "tập trường hợp có đóng không, ai thêm trường hợp mới".

Với phép tính:

- Có thể vượt 2,1 tỉ (tiền VND, mili giây): dùng `long`; tràn phải là lỗi thì dùng `Math.addExact`, `Math.multiplyExact`.
- Toán hạng có thể âm mà kết quả là chỉ số (shard, bucket): `Math.floorMod`.
- So object: `equals` hoặc `Objects.equals`; `==` chỉ cho primitive và enum.
- Kiểm tra khoảng số thực: viết dạng khẳng định rồi phủ định cả cụm, để bắt `NaN`.

Với rẽ nhánh:

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `if / else if`, guard clause | khoảng giá trị, điều kiện ghép | so một biến với nhiều hằng |
| Switch expression | tập giá trị đóng, muốn compiler kiểm đủ | điều kiện khoảng như `score >= 8` |
| Pattern switch (Java 21) | rẽ theo kiểu, kèm `when` | tập kiểu mở do module khác thêm |
| Đa hình, `Map<Key, Handler>` | nhánh theo "loại" dài mãi | 2–3 nhánh đơn giản, ít đổi |

## 4. Trong Java

**Ý chính:** vài lệnh chuẩn chặn phần lớn bẫy; bảng toán tử, bit, bù hai, switch cổ điển nằm trong các mục gập.

```java
long ttlMs = 30L * 24 * 60 * 60 * 1000;        // 2.592.000.000: hậu tố L ở toán hạng đầu
int total = Math.addExact(a, b);                // tràn thì ném ArithmeticException
int shard = Math.floorMod(key.hashCode(), 10);  // luôn 0..9, kể cả hash âm
boolean same = Objects.equals(ownerId, userId); // Long, Integer, String: không dùng ==
if (!(score >= 0 && score <= 10)) return INVALID; // bắt được cả NaN

String label = switch (status) {                // Java 14+: không lọt case, trả giá trị
    case PAID -> "Đã thanh toán";
    case SHIPPED, DELIVERED -> "Đang hoặc đã giao";
    case CANCELLED -> "Đã huỷ";
};                                              // enum: thiếu hằng là lỗi biên dịch

String kind = switch (obj) {                    // Java 21: switch theo kiểu
    case Integer i when i > 100 -> "số lớn " + i;
    case String s -> "chuỗi dài " + s.length();
    case null, default -> "khác";
};
```

Câu đố phỏng vấn hay nhắm vào: `x = x++`, `Integer` so bằng `==`, `short s = s + 1`, ba ngôi ném `NullPointerException`. Ở switch cổ điển, `long`, `float`, `double`, `boolean` vẫn không dùng được; switch trên primitive bằng pattern đến JDK 27 (9/2026) vẫn là preview (JEP 532), phải bật `--enable-preview`.

Ngôn ngữ khác: Go không báo tràn (kiểm bằng `math/bits`); C# có khối `checked`; Node.js dùng `BigInt` khi vượt 2^53 và so bằng `===`. Đọc trước: [biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java); đọc sau: [vòng lặp và hàm](/posts/java-co-ban-phan-2).

::::deep[Số học, gán, so sánh và logic: ví dụ đầy đủ]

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

Gán kép (`+=`, `*=`…) có ép kiểu ngầm: `short s = 1; s += 5;` chạy, `s = s + 5;` lỗi vì `s + 5` là `int`.

**So sánh và logic**

`&&`/`||` **ngắn mạch**: `&&` gặp vế trái `false`, `||` gặp vế trái `true` thì bỏ qua vế phải.

```java
int score = 72;
boolean passed = score >= 50;                 // true
boolean excellent = score >= 90 && passed;    // false
boolean retry = !passed || score < 75;        // true

// Ngắn mạch giúp tránh NullPointerException:
if (user != null && user.isActive()) { ... }
```

:::pitfall[`==` trên `Integer` chỉ đúng trong vùng cache -128..127]{level=junior}
Với object, `==` so *địa chỉ*, `equals()` so *nội dung*:

```java
Integer x = 127, y = 127;
x == y;          // true: Integer cache giữ sẵn các giá trị từ -128 tới 127
Integer m = 128, n = 128;
m == n;          // false: hai object khác nhau
m.equals(n);     // true
```
:::

**Nâng kiểu và bảng toán tử so sánh, logic**

Khi tính toán, `byte`, `short`, `char` luôn được nâng lên `int` trước.

| Toán tử | Ý nghĩa |
| --- | --- |
| `==`, `!=` | bằng, khác |
| `>`, `>=`, `<`, `<=` | lớn hơn, lớn hơn hoặc bằng, nhỏ hơn, nhỏ hơn hoặc bằng |
| `&&` | VÀ, **ngắn mạch**: vế trái `false` thì không xét vế phải |
| `\|\|` | HOẶC, ngắn mạch: vế trái `true` thì không xét vế phải |
| `!` | phủ định |
::::

::::deep[Tăng, giảm: tiền tố và hậu tố]
| Biểu thức (ban đầu `a = 5`) | Thứ tự thực hiện | Kết quả |
| --- | --- | --- |
| `b = a++` | gán `b = a` trước, rồi mới tăng `a` | `b = 5`, `a = 6` |
| `b = ++a` | tăng `a` trước, rồi mới gán | `a = 6`, `b = 6` |
| `b = a--` | gán trước, giảm sau | `b = 5`, `a = 4` |
| `b = --a` | giảm trước, gán sau | `a = 4`, `b = 4` |

`int x = 5; x = x++;` thì `x` vẫn là `5`: giá trị cũ được lấy ra, `x` lên 6, rồi giá trị cũ gán đè lại.

:::pitfall[`i++` không atomic]{level=mid}
Đọc, cộng, ghi là ba bước, nên nhiều thread `count++` sẽ mất lượt; dùng `AtomicInteger`/`LongAdder` hoặc khoá.
:::

**`a++` đứng một mình và hiểu lầm `g = f--`**

- Đứng một mình (`a++;` hoặc `++a;`) thì hai cách như nhau.
- Ví dụ `g = f--` hay bị chú thích là "f = f - 1; g = f". Đúng ra là `g = f;` rồi mới `f = f - 1` (output in ra là `g : 2, f : 1`).
- Atomic: chạy trọn một bước, không thread nào chen vào giữa được.
::::

::::deep[Bit, byte và đổi hệ cơ số]
| Đổi | Cách làm | Ví dụ |
| --- | --- | --- |
| Nhị phân → thập phân | Nhân từng bit với luỹ thừa của 2 theo vị trí (từ phải, bắt đầu 0) rồi cộng | `1101₂ = 8 + 4 + 0 + 1 = 13` |
| Thập phân → nhị phân | Chia liên tục cho 2, đọc số dư từ dưới lên | `13 → 6 dư 1 → 3 dư 0 → 1 dư 1 → 0 dư 1`, được `1101` |

1 byte = 8 bit (`b` là bit, `B` là byte); 1 KB = 1000 B nhưng 1 KiB = 1024 B, và RAM cùng `-Xmx512m` dùng hệ 1024.

:::pitfall[`Integer.MAX_VALUE + 1` quay vòng về `MIN_VALUE` mà không báo lỗi]{level=junior}
Số âm lưu theo **bù hai** (đảo bit rồi cộng 1), nên `Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`: tràn không ném lỗi.
:::

**Đơn vị và thêm ví dụ đổi hệ cơ số: 1101₂, 1010₂, 11011011₂ và 47**

Mạng 100 Mbps tức là 100 megabit/giây, khoảng 12,5 MB/giây. 1 KB = 1000 B là tiền tố SI, 1 KiB là tiền tố nhị phân; chỉ nhớ 1 KB = 1000 B là mới biết một nửa câu chuyện.

Viết đủ các luỹ thừa: `1101₂ = 1·2³ + 1·2² + 0·2¹ + 1·2⁰ = 8 + 4 + 0 + 1 = 13`.

Câu đố: `1010₂` bằng bao nhiêu? `0·2⁰ + 1·2¹ + 0·2² + 1·2³ = 0 + 2 + 0 + 8 = 10`. Một ví dụ dài hơn: `11011011₂ = 128 + 64 + 16 + 8 + 2 + 1 = 219` (bỏ qua các vị trí có bit 0, tức 32 và 4).

Với 47: `47 → 23 dư 1 → 11 dư 1 → 5 dư 1 → 2 dư 1 → 1 dư 0 → 0 dư 1`, đọc từ dưới lên được `101111₂`. Kiểm tra lại: `32 + 8 + 4 + 2 + 1 = 47`.
::::

::::deep[Ba ngôi, `instanceof`, toán tử bit và thứ tự ưu tiên]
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

Mỗi cặp bit cùng vị trí: `&` ra 1 khi cả hai là 1, `|` khi ít nhất một, `^` khi khác nhau. Với `5 = 0101`, `3 = 0011`: `5 & 3 = 1`, `5 | 3 = 7`, `5 ^ 3 = 6`, `5 << 2 = 20`, `5 >> 2 = 1`, `~5 = -6`.

Gặp ở bitmask quyền, feature flag, hash (`HashMap` dùng `h ^ (h >>> 16)`) và kiểm tra luỹ thừa của 2: `(n & (n - 1)) == 0`.

:::pitfall[`~5` bằng `-6` vì `int` có 32 bit chứ không phải 4]{level=junior}
`~5` đảo cả 28 bit 0 phía trước, ra số âm; quy tắc chung `~x == -x - 1`.
:::

**Tính tay với a = 5, b = 3: bảng chân trị, phép dịch và `~5`**

Viết ra nhị phân (chỉ ghi 4 bit cuối, các bit phía trước đều là 0): `5 = 0101`, `3 = 0011`. Bảng chân trị:

| bit x | bit y | `x & y` | `x \| y` | `x ^ y` |
| --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 0 | 0 |
| 0 | 1 | 0 | 1 | 1 |
| 1 | 0 | 0 | 1 | 1 |
| 1 | 1 | 1 | 1 | 0 |

```text
  0101 (5)      0101 (5)      0101 (5)
& 0011 (3)    | 0011 (3)    ^ 0011 (3)
  ----          ----          ----
  0001 = 1      0111 = 7      0110 = 6
```

- `5 << 2`: dịch trái 2 bit, `0101` thành `010100` = 20, tức `5 · 2²`.
- `5 >> 2`: dịch phải 2 bit, `0101` thành `0001` = 1, tức `5 / 2²` làm tròn xuống. Chỗ trống bên trái được lấp bằng **bit dấu**: số dương lấp 0, số âm lấp 1, nên `-20 >> 2 == -5`. Toán tử `>>>` thì luôn lấp 0.
- `~5 == -6`: hay gặp cách viết `~5` thành `~0101 = 1010` rồi ghi kết quả -6, dễ làm người đọc tưởng `1010` chính là -6. Thực tế `~5` là `11111111 11111111 11111111 11111010`. Bit đầu là 1 nên đây là số âm theo bù hai; đảo bit rồi cộng 1 để đọc giá trị: `0…0101 + 1 = 6`, vậy kết quả là -6.

Ví dụ của quy tắc `~x == -x - 1`: `~0 == -1`, `~-1 == 0`. Tự kiểm tra bằng `Integer.toBinaryString(~5)`. Java có sẵn `Integer.toBinaryString`, `Integer.parseInt("1101", 2)`, `Integer.toHexString`.

**Thứ tự ưu tiên (rút gọn)**

`()` > hậu tố `a++` > tiền tố `++a`, `!`, ép kiểu > `* / %` > `+ -` > `<< >>` > `< > instanceof` > `== !=` > `&` > `^` > `|` > `&&` > `||` > `?:` > `=` và `+=`...

Không chắc thì thêm ngoặc. `"" + 1 + 2` ra `"12"`, `1 + 2 + ""` ra `"3"`, vì `+` đi từ trái sang phải.
::::

::::deep[if, guard clause và toán tử ba ngôi]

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

Xét từ trên xuống, **chỉ một nhánh** chạy. Hay dùng *guard clause*: input sai thì `return`/`throw` ngay đầu hàm cho đỡ lồng.

```java
static BigDecimal discount(Order order) {
    if (order == null) throw new IllegalArgumentException("order is required");
    if (!order.isPaid()) return BigDecimal.ZERO;
    // phần logic chính không phải lồng trong if nào
    return order.total().multiply(new BigDecimal("0.05"));
}
```

**Toán tử ba ngôi**

Chọn ngắn gọn giữa hai giá trị; đừng lồng ba ngôi.

:::pitfall[Ba ngôi trộn `int` và `Integer` có thể ném `NullPointerException`]{level=mid}
`Integer v = flag ? 1 : nullableInteger;` bị unboxing về `int` trước, gặp `null` thì ném lỗi.
:::
::::

::::deep[switch cổ điển, switch expression, pattern switch và phiên bản]
Cổ điển: mỗi case cần `break`, quên là *lọt* (fall-through) xuống case dưới.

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

**Switch expression (Java 14+)** dùng mũi tên, không lọt case, trả về giá trị; trên enum hoặc sealed type, compiler bắt xử lý đủ trường hợp.

```java
String dayName = switch (day) {
    case 1 -> "Chủ nhật";
    case 2, 3, 4, 5, 6, 7 -> "Thứ " + day;
    default -> throw new IllegalArgumentException("Ngày không hợp lệ: " + day);
};
```

:::til[Pattern matching cho switch (Java 21)]{level=mid}
Switch trên kiểu dữ liệu, kèm điều kiện `when`:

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

Switch được trên `byte`, `short`, `char`, `int` (và wrapper), `String`, `enum`; từ Java 21 là mọi kiểu tham chiếu khi dùng pattern. `long`, `float`, `double`, `boolean` **không** dùng được ở switch cổ điển.

:::tradeoff[`if`/`else if` hay `switch`]{level=junior}
| | if / else if | switch |
| --- | --- | --- |
| Điều kiện | Bất kỳ biểu thức boolean nào, kể cả khoảng giá trị | So khớp giá trị cụ thể (hoặc pattern ở Java 21) |
| Kiểu | Bất kỳ | Giới hạn như trên |
| Số nhánh chạy | Đúng một | Một, hoặc nhiều nếu quên `break` (cổ điển) |
| Kiểm tra đủ trường hợp | Không | Có, với switch expression trên enum/sealed |

Chuỗi `if/switch` theo "loại" dài mãi: chuyển sang **đa hình** ([OOP](/posts/lap-trinh-huong-doi-tuong)) hoặc `Map<Key, Handler>`.
:::

**Phiên bản, sealed type và nhãn case**

- Ở Java 12–13 switch expression mới là bản preview, nên tài liệu ghi "từ Java 12" là chưa chính xác.
- Sealed type: kiểu chỉ cho phép một danh sách lớp con cố định.
- Ghép pattern switch với sealed interface và record pattern (không cần `default`, thêm kiểu con là lỗi biên dịch ở mọi chỗ chưa xử lý) có ở [bài Java 17, 21 và 25](/posts/java-17-21-record-sealed-pattern-matching).
- Nhãn `case` phải là hằng số lúc biên dịch.
- Đôi khi "var" bị liệt kê trong danh sách kiểu, nhưng `var` không phải kiểu: nó chỉ là biến có kiểu được suy ra từ một trong các kiểu trên.
::::


::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [JEP 361: Switch Expressions](https://openjdk.org/jeps/361): chính thức ở Java 14, preview ở 12 và 13.
- [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394): Java 16.
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441): Java 21, gồm `case null` và tên hằng enum đầy đủ trong `case`; [JEP 433](https://openjdk.org/jeps/433) đổi lỗi khi switch enum gặp hằng lạ sang `MatchException`.
- [JDK 27](https://openjdk.org/projects/jdk/27/): GA 15/9/2026, primitive pattern vẫn preview lần năm ([JEP 532](https://openjdk.org/jeps/532)).
- [JLS §5.1.7 Boxing Conversion](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.1.7): bảo đảm cache -128..127; [`Integer.valueOf`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html#valueOf(int)) có thể cache rộng hơn.
- [`Math`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html): `addExact`, `floorMod`, và `abs(Integer.MIN_VALUE)` trả về chính nó (số âm).
- [Error Prone `BoxedPrimitiveEquality`](https://errorprone.info/bugpattern/BoxedPrimitiveEquality).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết đúng cú pháp nhưng hay chọn sai kiểu và bỏ sót giá trị biên; việc của bạn là nêu giá trị biên và đọc kỹ từng `==`, `%`, `default`.

**Giao cho AI:** sinh test giá trị biên (`0`, `-1`, `Integer.MIN_VALUE`, `Integer.MAX_VALUE`, `127` và `128`, `NaN`, `null`), chuyển chuỗi `if` thành switch expression, giải thích phép bit lạ.

**Tự kiểm trong code AI viết:**

- [ ] Phép nhân, cộng dồn có thể vượt 2,1 tỉ dùng `long` (hậu tố `L` ở toán hạng đầu) hoặc `Math.*Exact`.
- [ ] Không có `%` trên giá trị có thể âm khi kết quả dùng làm chỉ số; không có `Math.abs(x) % n`.
- [ ] Không có `==` giữa `Integer`, `Long`, `String`; bật `BoxedPrimitiveEquality` của Error Prone hoặc inspection của IDE trong CI.
- [ ] Switch trên enum của chính service không có `default`.
- [ ] Kiểm tra khoảng số thực bắt được `NaN`.
- [ ] Ba ngôi không trộn `int` với `Integer` có thể `null`; chia số thực viết `(double) a / b`, không phải `(double) (a / b)`.

**Prompt mẫu:**

```text
Viết test JUnit 5 cho hàm dưới đây, chỉ tập trung vào giá trị biên:
0, -1, Integer.MIN_VALUE, Integer.MAX_VALUE, 127 và 128 (nếu có wrapper), NaN (nếu có số thực), null.
Với mỗi phép +, *, %, == trong hàm: nói nó có thể tràn, ra số âm hay so định danh không, và test nào chứng minh.
Không sửa hàm; chỉ liệt kê lỗi kèm test đỏ.
```

## 6. Bài tập thời AI

**Ý chính:** tìm giá trị biên AI bỏ sót, chọn cách rẽ nhánh, đọc sự cố.

### Bài 1: Duyệt hàm chọn shard AI viết

AI mô tả: "Luôn ra chỉ số không âm; đã thử 1 triệu UUID, không có số âm." Hệ thống có 10 shard. Tìm input làm hàm hỏng, viết test chứng minh, sửa mà không dời key nào đang có.

```java
static int shardFor(String key, int shards) {
    return Math.abs(key.hashCode()) % shards;
}
```

::::deep[Lời giải Bài 1: `Math.abs(Integer.MIN_VALUE)` vẫn âm]
`Math.abs(Integer.MIN_VALUE)` trả về chính `Integer.MIN_VALUE`, vì +2.147.483.648 không biểu diễn được trong `int`. Chuỗi `"polygenelubricants"` có `hashCode()` đúng bằng `Integer.MIN_VALUE`, nên `shardFor("polygenelubricants", 10)` ra `-8` và `shards[-8]` ném `ArrayIndexOutOfBoundsException`. Mình chạy lại trên JDK 21: đúng như vậy.

Vì sao test của AI xanh: xác suất một hash ngẫu nhiên đúng bằng `MIN_VALUE` là 1/2^32, 1 triệu UUID gần như chắc không gặp. Với 16 shard hàm còn "đúng" vì `MIN_VALUE` chia hết cho 16 và ra `0`; lỗi chỉ lộ khi số shard không phải luỹ thừa của 2.

```java
@Test
void minValueHashStaysInRange() {
    assertEquals(Integer.MIN_VALUE, "polygenelubricants".hashCode());
    int s = shardFor("polygenelubricants", 10);
    assertTrue(s >= 0 && s < 10, "shard = " + s);
}
```

Sửa: đừng đổi hẳn sang `Math.floorMod(h, shards)`. Với hash âm, hai công thức cho kết quả khác nhau (`h = -13`: `abs` cho 3, `floorMod` cho 7). Mọi key có hash âm sẽ bị dời sang shard khác, không tìm thấy dữ liệu cũ. Giữ công thức cũ cho mọi hash, chỉ chặn đúng một giá trị chưa từng lưu được:

```java
static int shardFor(String key, int shards) {
    int h = key.hashCode();
    if (h == Integer.MIN_VALUE) return 0;   // trước đây ném lỗi, nên chưa có dữ liệu nào ở đây
    return Math.abs(h) % shards;
}
```

Hệ thống mới thì dùng `Math.floorMod` ngay từ đầu. `Math.absExact` ném `ArithmeticException` thay vì trả số âm, hợp khi muốn lỗi lộ ra sớm.
::::

### Bài 2: Chọn cách rẽ nhánh cho phí giao dịch

Phí tính theo loại `TOPUP`, `TRANSFER`, `WITHDRAW`; mỗi quý thêm khoảng một loại. AI đưa hai phương án: (A) switch expression trên enum `TxType`, không `default`; (B) `Map<TxType, FeeRule>`, mỗi quy tắc là một Spring bean. Chọn, giải thích, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
**Chọn A** khi mỗi quy tắc là một công thức thuần (phần trăm, mức tối thiểu), ít loại và do service này sở hữu. Thêm `TxType.REFUND` mà quên tính phí là lỗi biên dịch đúng chỗ cần sửa.

**Chọn B** khi một quy tắc cần dependency (gọi tỉ giá, đọc cấu hình đối tác), hoặc module, team khác thêm loại mới. Đổi lại B mất kiểm tra đủ lúc biên dịch, nên thêm kiểm tra lúc khởi động: duyệt `TxType.values()`, thiếu quy tắc thì app không lên.

**Không chọn cả hai** khi bộ phận vận hành đổi mức phí hằng tuần: mức phí là dữ liệu, để bảng DB; code chỉ giữ vài *kiểu* công thức. Bên trong một quy tắc, bậc phí theo số tiền là điều kiện khoảng, dùng `if` chứ không dùng `switch`.
::::

### Bài 3: Đọc sự cố: 403 sau một refactor

Sau deploy 14:05, 403 ở `GET /orders/{id}` tăng từ 0,1% lên 38%, bằng tỉ lệ request từ app mobile. Log: `ownerId=10452 currentUserId=10452 allowed=false`. Diff: DTO đổi `long ownerId` thành `Long ownerId`. Kiểm quyền là `order.ownerId() == principal.userId()`; principal web trả `long`, mobile trả `Long`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** web so `Long` với `long`, Java unbox rồi so giá trị nên vẫn đúng. Mobile so `Long` với `Long`: `==` so hai object, chỉ trùng khi id nằm trong cache -128..127. Test dùng id 1 đến 50 nên xanh.

**15 phút:** rollback bản deploy, hoặc hotfix `Objects.equals(order.ownerId(), principal.userId())`. Lỗi này từ chối nhầm chứ không cho phép nhầm, nên không có dữ liệu bị lộ; chỉ cần báo đội mobile và theo dõi 403 về lại 0,1%.

**Sửa gốc:** bật `BoxedPrimitiveEquality` (Error Prone) hoặc inspection tương đương làm lỗi build; giữ id là `long` trong domain, chỉ dùng `Long` ở lớp nhận JSON; test kiểm quyền dùng id lớn hơn 127.
::::

::::deep[Bài luyện cơ bản nhóm 3: đề]
Code đã chạy thử trên JDK 21.

**3.1. Khai báo một `String` rồi in ra:** `String course = "Backend"; System.out.println(course);`.

**3.2. Một số nguyên là chẵn hay lẻ, âm hay dương; mỗi kết luận in trên một dòng.**

**3.3. Tổng, hiệu, tích, thương của hai số nguyên; phép chia phải ép kiểu và kiểm tra mẫu khác 0.**

**3.4. So sánh hai số:** `Integer.compare(a, b)` trả về số âm, 0 hoặc số dương; sau đó dùng `if/else if/else` để in "a lớn hơn", "b lớn hơn" hoặc "bằng nhau".

**3.5. Chu vi và diện tích hình chữ nhật cạnh a, b:** `2 * (a + b)` và `a * b`. Nên kiểm tra `a > 0 && b > 0` trước.

**3.6. Ba số thực có tạo thành tam giác không (in YES/NO).**

**3.7. Đổi thập phân ↔ nhị phân**, dùng đúng thuật toán "chia 2 lấy dư" và "nhân 2 cộng bit" ở phần "Bit, byte và hệ nhị phân" phía trên.
::::

::::deep[Lời giải nhóm 3: 3.2, 3.3, 3.6, 3.7]
**3.2.**

```java
static String describeNumber(int n) {
    String parity = n % 2 == 0 ? "chẵn" : "lẻ";    // dùng n % 2 != 0 cho lẻ; n % 2 == 1 sai với số âm
    String sign = n > 0 ? "dương" : n < 0 ? "âm" : "bằng 0";
    return parity + "\n" + sign;
}
```

Bẫy: `-7 % 2 == -1` chứ không phải `1`, nên kiểm tra lẻ bằng `n % 2 == 1` sẽ sai với số âm.

**3.3.**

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

**3.6.**

```java
static boolean isTriangle(double a, double b, double c) {
    return a > 0 && b > 0 && c > 0 && a + b > c && a + c > b && b + c > a;
}
System.out.println(isTriangle(3, 4, 5) ? "YES" : "NO");
```

**3.7.**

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
::::

::::deep[Bài luyện cơ bản nhóm 4: đề]
**4.1. Xếp loại học lực theo điểm trung bình (thang 10).** Từ 9 trở lên là Xuất sắc, từ 8 là Giỏi, từ 6,5 là Khá, từ 5 là Trung bình, dưới 5 là Yếu, ngoài [0, 10] là không hợp lệ.

**4.2. Nhập số từ 1 tới 7, in tên thứ trong tuần (1 là Monday), ngoài khoảng thì in `Invalid day number!`.**
::::

::::deep[Lời giải nhóm 4: 4.1 và 4.2]
**4.1.**

```java
static String grade(double score) {
    if (!(score >= 0 && score <= 10)) return "Không hợp lệ";   // bắt được cả NaN
    if (score >= 9) return "Xuất sắc";
    if (score >= 8) return "Giỏi";
    if (score >= 6.5) return "Khá";
    if (score >= 5) return "Trung bình";
    return "Yếu";
}
// 9.0 -> Xuất sắc, 8.99 -> Giỏi, 4.9 -> Yếu, 11 -> Không hợp lệ
```

Bảng gốc ghi các khoảng như "8,0 – 9,0" và "9,0 – 10,0", nên điểm 9,0 thuộc khoảng nào là không rõ. Khi viết điều kiện, luôn chốt mỗi khoảng là **nửa mở** (`[8, 9)`); xét từ trên xuống thì mỗi `if` chỉ cần một cận dưới.

:::pitfall[`score < 0 || score > 10` để lọt `NaN`]{level=junior}
Mọi phép so sánh với `NaN` đều trả về `false`, nên `Double.NaN < 0 || Double.NaN > 10` là `false` và `NaN` đi qua được bước kiểm tra "ngoài khoảng". Nếu `grade` kiểm tra theo cách đó, `NaN` sẽ trượt qua mọi `if` và thành "Yếu".

Viết điều kiện ở dạng khẳng định rồi phủ định cả cụm, `!(score >= 0 && score <= 10)`, thì `NaN` bị coi là không hợp lệ. `NaN` xuất hiện thật, ví dụ `0.0 / 0` khi tính trung bình của danh sách rỗng.
:::

**4.2.**

```java
static String dayName(int day) {
    return switch (day) {
        case 1 -> "Monday";
        case 2 -> "Tuesday";
        case 3 -> "Wednesday";
        case 4 -> "Thursday";
        case 5 -> "Friday";
        case 6 -> "Saturday";
        case 7 -> "Sunday";
        default -> "Invalid day number!";
    };
}
```

Code thật thì dùng `java.time.DayOfWeek.of(day)`: nó dùng đúng quy ước 1 = Monday theo ISO-8601 và ném `DateTimeException` khi ngoài khoảng, nên không phải tự viết bảng.
::::


## Ghi nhớ

- [ ] Tìm được chỗ tràn số khi nhân thời gian hay tiền; sửa bằng `long` hoặc `Math.multiplyExact`.
- [ ] Giải thích được vì sao `-7 % 2 == -1` và khi nào cần `Math.floorMod`.
- [ ] Giải thích được vì sao `Integer` 127 so `==` ra `true` còn 128 ra `false`.
- [ ] Tính tay được `5 & 3`, `5 >> 2`, `~5`, và nói được vì sao `~5` là số âm.
- [ ] Biết vì sao `count++` không an toàn giữa nhiều thread và dùng gì thay.
- [ ] Biết vì sao `s += 1` biên dịch được còn `s = s + 1` với `short` thì không.
- [ ] Biết khi nào dùng `if`, khi nào dùng switch expression, khi nào chuyển sang đa hình.
- [ ] Duyệt code AI viết: nêu giá trị biên, đòi test đỏ cho từng `+`, `*`, `%`, `==`.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| two's complement | /tuːz ˈkɑːmplɪmənt/ | bù hai | "Negative integers are stored in two's complement." |
| short-circuit evaluation | /ʃɔːrt ˈsɜːrkɪt/ | đánh giá ngắn mạch | "&& uses short-circuit evaluation, which prevents a null pointer exception." |
| fall-through | /ˈfɔːl θruː/ | lọt case trong switch | "A missing break causes fall-through in a classic switch." |
| exhaustive | /ɪɡˈzɔːstɪv/ | đầy đủ mọi trường hợp | "Switch expressions over sealed types must be exhaustive." |
| guard clause | /ɡɑːrd klɔːz/ | điều kiện thoát sớm | "I prefer guard clauses to deeply nested if statements." |
| remainder | /rɪˈmeɪndər/ | phần dư (`%`) | "In Java the remainder takes the sign of the dividend." |
| bitwise operator | /ˈbɪtwaɪz/ | toán tử thao tác bit | "Feature flags are often stored as a bitmask and checked with bitwise AND." |
| compound assignment | /ˈkɑːmpaʊnd/ | toán tử gán kép (`+=`, `*=`) | "Compound assignment includes an implicit narrowing cast." |
| pattern matching | /ˈpætərn ˈmætʃɪŋ/ | so khớp theo kiểu/cấu trúc | "Pattern matching for switch lets me branch on the type and bind a variable at once." |
| truth table | /truːθ ˈteɪbl/ | bảng chân trị | "From the truth table, XOR is 1 only when the two bits differ." |

Muốn đọc thêm, sách *Introduction to Java Programming and Data Structures* (Y. Daniel Liang, bản 11) là một tài liệu tốt.
