---
title: "Lập trình hướng đối tượng: wrapper class, BigInteger/BigDecimal và String"
description: "Vì sao tiền lệch 1 đồng mà không báo lỗi, vì sao so hai id bằng == chỉ đúng tới 127; cách chọn giữa double, long, BigDecimal, wrapper và String/StringBuilder; cách duyệt code tính tiền do AI viết."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [wrapper-class, autoboxing, biginteger, bigdecimal, stringbuilder]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · **5. Wrapper, BigDecimal, String**

:::summary
```mermaid
flowchart LR
  D["double: 0.1 + 0.2"] --> D2["BigDecimal hoặc long đơn vị nhỏ nhất"]
  R["Làm tròn mỗi dòng"] --> R2["một quy tắc, một chỗ"]
  W["Long == Long"] --> W2["equals"]
  S["+= trong vòng lặp"] --> S2["StringBuilder, String.join"]
```

- `double` là số nhị phân: `0.1 + 0.2` ra `0.30000000000000004`; tiền dùng `BigDecimal` hoặc `long` theo đơn vị nhỏ nhất.
- `BigDecimal` tạo từ `String`, chia kèm scale + `RoundingMode`, so bằng `compareTo` vì `equals` so cả scale.
- Làm tròn ở dòng hay ở tổng cho hai kết quả khác nhau; chốt một quy tắc và một chỗ.
- Wrapper cache -128..127 nên `==` chỉ tình cờ đúng; unbox `null` ném `NullPointerException`.
- `String` bất biến; nối trong vòng lặp là O(n²), dùng `StringBuilder` hoặc `String.join`.

**Đọc tiếp nếu:** service của bạn tính tiền, chia hoá đơn, so id kiểu `Long`, hoặc bạn sắp duyệt code tính tiền AI viết.
:::

::::sheet
### Wrapper và autoboxing
Primitive không phải object, nên mỗi primitive có một **wrapper** bất biến, `final` để dùng trong generics và nhận `null`. **Autoboxing**: compiler tự đổi `int ↔ Integer`.

| Primitive | Wrapper |
| --- | --- |
| `int` | `Integer` |
| `long` | `Long` |
| `double` | `Double` |
| `char`, `boolean` | `Character`, `Boolean` |

### Ba bẫy của wrapper
`Integer.valueOf` **cache** -128 tới 127, nên `==` chỉ tình cờ đúng trong khoảng đó. Unbox `null` ném **NullPointerException**.

```java
Integer x = 127, y = 127;  x == y;  // true
Integer a = 128, b = 128;  a == b;  // false
a.equals(b);                        // true
Integer count = map.get("x");
int c = count;          // NPE nếu key không có
list.remove(1);         // xoá vị trí 1, không phải giá trị
```

### BigDecimal cho tiền
`double` là số nhị phân, không biểu diễn chính xác 0,1. **BigDecimal** = phần số nguyên bên trong + **scale**; là chuẩn để tính tiền.

- Tạo từ `String` hoặc `valueOf`, không từ `double`
- Chia luôn kèm scale + `RoundingMode`
- So giá trị bằng `compareTo`; `equals` so cả scale
- Cột DB `NUMERIC(19, 4)`, không dùng `FLOAT`

### BigInteger: mod và remainder
**BigInteger** là số nguyên độ lớn tuỳ ý (RSA, giai thừa lớn). `remainder` giữ dấu số bị chia như `%`; **mod** luôn trong `[0, m)`.

| Phép | Kết quả |
| --- | --- |
| `-7 remainder 5` | `-2` |
| `-7 mod 5` | `3` |
| `mod` với modulus âm | `ArithmeticException` |

### String và StringBuilder
**String** bất biến: an toàn cho string pool, thread-safe, cache được hash. Nối trong vòng lặp tạo chuỗi mới mỗi vòng, **O(n²)**.

```mermaid
flowchart TD
  A{"Ghép chuỗi ở đâu?"} -->|"Một biểu thức"| B["Dùng +, compiler tối ưu"]
  A -->|"Trong vòng lặp"| C["StringBuilder: O(n)"]
  A -->|"Danh sách có dấu phân cách"| D["String.join"]
  A -->|"Nhiều thread sửa chung"| E["StringBuffer, hiếm khi cần"]
```

### Ghi nhớ
- Luôn so wrapper và chuỗi bằng `equals`.
- `new Integer(..)` deprecated để xoá; dùng `valueOf` hoặc autoboxing.
- `Double.MIN_VALUE` là số dương nhỏ nhất, không phải số âm.
- Làm shard index từ số có thể âm: dùng `mod`.
### Điểm phỏng vấn
- `Integer a = 1000, b = 1000; a == b`? → `false`, ngoài cache -128..127.
- Vì sao không dùng `double` tính tiền? → Không biểu diễn chính xác 0,1.
- `BigDecimal` làm key `HashMap`? → `2.0` và `2.00` là hai key khác.
### Lỗi thường gặp
- `new BigDecimal(0.1)` ra `0.1000000000000000055...`.
- Chia 1 cho 3 bằng `divide` không kèm scale: ném `ArithmeticException`.
- `Long sum += i` trong vòng lặp nóng tạo hàng triệu object.
::::

## 1. Vấn đề thật

Hoá đơn ba dòng, mỗi dòng 333.333đ, VAT 10%. Màn hình giỏ hàng làm tròn VAT từng dòng rồi cộng: **99.999đ**. Báo cáo kế toán tính VAT trên tổng: **100.000đ**. Đối soát báo lệch hằng ngày, không có exception nào.

## 2. Vì sao tiền lệch mà không báo lỗi

**Ý chính:** máy tính lưu số theo một biểu diễn hữu hạn; mỗi lần đổi biểu diễn hoặc làm tròn là một chỗ có thể mất tiền âm thầm.

```mermaid
flowchart TD
  I["Giá nhập: 0.1"] --> F{"Lưu kiểu gì?"}
  F -->|"double (nhị phân)"| X["0.1000000000000000055...: sai từ lúc lưu"]
  F -->|"thập phân, có scale"| Y["0.1 chính xác"]
  Y --> Z{"Chia, nhân VAT"}
  Z -->|"làm tròn từng dòng"| A["99.999đ"]
  Z -->|"làm tròn trên tổng"| B["100.000đ"]
```

Lỗi này không riêng Java. `Number` của JavaScript, `float64` của Go, `float` của Python đều là IEEE 754 nhị phân; C# có `decimal`, Python có `Decimal`, PostgreSQL có `NUMERIC`.

| Nguồn sai | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Số nhị phân | `0.1 + 0.2 != 0.3`, tổng lệch vài phần tỉ | 0,1 không biểu diễn chính xác bằng bit |
| Làm tròn | lệch 1 đồng giữa hai màn hình | làm tròn ở hai chỗ, hai quy tắc |
| Chia đều | chia 100.000đ cho 3 người ra 99.999đ | phần dư bị bỏ |
| So sánh | `2.0` và `2.00` là hai key, `Long` 128 khác 128 | so cả scale, so địa chỉ object thay vì giá trị |

## 3. Mô hình tư duy

**Ý chính:** với mỗi con số, hỏi nó đếm thứ gì, cần chính xác tới đâu, và ai làm tròn ở bước nào; rồi chọn kiểu đơn giản nhất mà đủ.

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `long` theo đơn vị nhỏ nhất (đồng, cent) | một loại tiền, chỉ cộng trừ, cần nhanh | có tỉ giá, lãi suất nhiều chữ số thập phân |
| `BigDecimal` | tiền có nhân chia, tỉ giá, thuế | vòng lặp tính toán khoa học cần tốc độ |
| `double` | đo đạc, thống kê, điểm ML | tiền, số lượng phải khớp tuyệt đối |
| `BigInteger` | số nguyên vượt `long` (~9,2 × 10¹⁸): mật mã, giai thừa | id thường, bộ đếm |
| Wrapper (`Integer`, `Long`) | generics, giá trị có thể vắng (`null`) | vòng lặp nóng; so sánh bằng `==` |
| `StringBuilder` | ghép chuỗi trong vòng lặp | một biểu thức `+` đơn lẻ |

Ba quy tắc giữ tiền đúng:

- Chỉ làm tròn ở **một chỗ** đã thống nhất với kế toán (dòng hay tổng), ghi vào code bằng một hàm duy nhất.
- Chia đều thì phần dư phải đi đâu đó: tổng các phần luôn bằng tổng ban đầu.
- Cột database khớp kiểu Java: `NUMERIC(19, 4)` cho `BigDecimal`, `BIGINT` cho `long`.

## 4. Trong Java

**Ý chính:** bốn quy tắc dùng `BigDecimal`, một quy tắc cho wrapper, một cho chuỗi.

```java
BigDecimal price = new BigDecimal("19.99");          // từ String, không từ double
BigDecimal vat = price.multiply(new BigDecimal("0.10"))
        .setScale(0, RoundingMode.HALF_UP);          // làm tròn ở đúng một chỗ
BigDecimal share = total.divide(BigDecimal.valueOf(3),
        0, RoundingMode.DOWN);                       // chia luôn kèm scale + RoundingMode
boolean same = a.compareTo(b) == 0;                  // so giá trị, bỏ qua scale

Long userId = order.getUserId();
boolean owner = userId.equals(currentUser.getId());  // không dùng == trên wrapper

String csv = String.join(",", ids);                  // không += trong vòng lặp
```

Ngôn ngữ khác: C# dùng `decimal`; Python `decimal.Decimal` với `ROUND_HALF_EVEN`. Go không có kiểu thập phân chuẩn, thường dùng `int64` đơn vị nhỏ nhất hoặc thư viện `shopspring/decimal`; Node.js dùng số nguyên đơn vị nhỏ nhất hoặc `BigInt`. Code dưới đây đã chạy trên JDK 21.

::::deep[Wrapper class: bảng primitive, autoboxing và ba bẫy]
Nên đọc trước [phần 2 về object bất biến](/posts/bat-bien-equals-hashcode-va-final): wrapper, `BigDecimal` và `String` đều bất biến. Ba nhóm class "nền" backend Java dùng hằng ngày nhưng hay dùng sai: wrapper class, `BigInteger`/`BigDecimal` và `String`/`StringBuilder`. Autoboxing tiện nhưng sinh ba bẫy: `==`, unbox `null` và chi phí tạo object.

**Hình dung:** wrapper là cái hộp đựng một con số: hai hộp giống nhau chưa chắc là một hộp (`==`), hộp rỗng (`null`) mở ra thì lỗi.

Wrapper dùng ở chỗ primitive không vào được: generics (`List<int>` không hợp lệ), giá trị `null`, method tiện ích. Wrapper là class **bất biến** và `final`.

| Primitive | Wrapper | | Primitive | Wrapper |
| --- | --- | --- | --- | --- |
| `byte` | `Byte` | | `float` | `Float` |
| `short` | `Short` | | `double` | `Double` |
| `int` | `Integer` | | `char` | `Character` |
| `long` | `Long` | | `boolean` | `Boolean` |

**Autoboxing / unboxing**: compiler tự đổi `int ↔ Integer`. `Integer c = a + b;` chạy được vì `a`, `b` được unbox, cộng, rồi box lại.

```java
Integer a = 1, b = 2;
Integer c = a + b;                       // unbox, cộng, rồi box: Integer.valueOf(a.intValue() + b.intValue())

int parsed = Integer.parseInt("42");     // String -> int
Integer boxed = Integer.valueOf("42");   // String -> Integer (có dùng cache)
String bin = Integer.toBinaryString(10); // "1010"
int max = Integer.MAX_VALUE;             // 2147483647
Character.isDigit('7');                  // true
Boolean.parseBoolean("TRUE");            // true (không phân biệt hoa thường)
Double.compare(0.1 + 0.2, 0.3);          // 1
```

:::pitfall[Wrapper: `==`, unbox `null` và chi phí boxing gây lỗi production]{level=mid}
1. **`==`:** cache -128 tới 127, nên `Integer x = 127, y = 127; x == y` là `true`, với 128 thì `false`. Dùng `equals`.
2. **Unbox `null`:** `Integer count = map.get("x"); int c = count;` ném `NullPointerException` nếu thiếu key; `Integer` từ JPA hay JSON có thể là `null`.
3. **Chi phí:** `Long sum = 0L; for (...) sum += i;` tạo hàng triệu `Long`; vòng lặp nóng dùng primitive hoặc `IntStream`.
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo vị trí, không theo giá trị]{level=junior}
Muốn xoá **giá trị** 1 thì gọi `list.remove(Integer.valueOf(1))`.
:::

:::pitfall[`new Integer(...)` đã deprecated để xoá: dùng `Integer.valueOf` hoặc autoboxing]{level=mid}
Constructor mọi wrapper `@Deprecated` từ Java 9, `forRemoval = true` từ Java 16 (JEP 390). `new Integer(2) == new Integer(2)` là `false`, `Integer.valueOf(2) == Integer.valueOf(2)` là `true` (cùng object cache).
:::

Wrapper số kế thừa `java.lang.Number` và implement `Comparable`, nên chung `MIN_VALUE`/`MAX_VALUE`, `xxxValue()`, `compare`, `valueOf`/`parseXxx`.

Hay nhầm: `Double.MIN_VALUE` là số **dương** nhỏ nhất; `byteValue()`, `intValue()` cắt bit hoặc bỏ phần thập phân mà không báo lỗi.
::::

::::deep[API wrapper số, cơ số, cache và constructor cũ]
Các wrapper số: `Byte`, `Short`, `Integer`, `Long`, `Float`, `Double`. Overload nhận cơ số (radix) chỉ có ở wrapper số **nguyên**.

| Nhóm | Method | Ghi chú |
| --- | --- | --- |
| Hằng số | `MIN_VALUE`, `MAX_VALUE` | Với `Float`/`Double`, `MIN_VALUE` là số **dương** nhỏ nhất (`4.9E-324`), không phải số âm nhỏ nhất. Số âm nhỏ nhất là `-Double.MAX_VALUE`. |
| Chuyển đổi (từ `Number`) | `byteValue()`, `shortValue()`, `intValue()`, `longValue()`, `floatValue()`, `doubleValue()` | Thu hẹp kiểu thì cắt bit hoặc bỏ phần thập phân: `Integer.valueOf(300).byteValue()` là `44`, `Double.valueOf(3.99).intValue()` là `3`. |
| So sánh | `compareTo(other)`, static `compare(a, b)` | Trả về số âm, 0 hoặc dương. |
| Chuỗi | `toString()`, static `valueOf(String)` (trả về wrapper), static `parseInt(String)` / `parseDouble(String)`... (trả về primitive) | Chuỗi sai định dạng ném `NumberFormatException`. |
| Cơ số | `Integer.parseInt(s, radix)`, `Integer.valueOf(s, radix)`, `Integer.toString(i, radix)`, tương tự cho `Long`, `Short`, `Byte` | Chỉ có ở wrapper số **nguyên**. |

```java
Integer.parseInt("ff", 16);        // 255
Integer.valueOf("1010", 2);        // 10
Integer.toString(255, 2);          // "11111111"
Long.parseLong("zz", 36);          // 1295
Integer.valueOf(5).compareTo(7);   // -1
Double.valueOf(9.75).intValue();   // 9
```

:::pitfall[`Double` không có `parseDouble(String, radix)` hay `valueOf(String, radix)`]{level=junior}
Một sơ đồ UML của `Integer` và `Double` hay gặp liệt kê `Double.valueOf(String, int radix)` và `Double.parseDouble(String, int radix)`. Hai method này không có trong JDK: overload nhận cơ số chỉ có ở `Byte`, `Short`, `Integer`, `Long`. `Double.parseDouble` chỉ nhận chuỗi thập phân hoặc chuỗi hex dạng `"0x1p4"` (giá trị 16.0).
:::

:::til[Cache của `Integer` có thể nới rộng bằng `-XX:AutoBoxCacheMax`]{level=senior}
JLS chỉ bắt buộc cache -128 tới 127. Với HotSpot, cờ `-XX:AutoBoxCacheMax=<n>` nới cận trên của cache cho riêng `Integer` (`Long`, `Short`, `Byte` vẫn cố định -128..127). Thêm lý do để không dựa vào `==` trên wrapper: kết quả có thể đổi theo cờ JVM.
:::

**Bảng ánh xạ hay ghi sai:** thiếu dòng `int`, và ghi `long → Integer`. Đúng là `int → Integer`, `long → Long`.

**Constructor cũ:** hay gặp cách trình bày coi `Integer x = new Integer(2)` tương đương `Integer x = 2`, và `int i = new Integer(1)` tương đương `int i = 1`. Không tương đương: `new` luôn tạo object mới. Deprecated áp cho mọi wrapper (`new Integer(..)`, `new Long(..)`, `new Double(..)`, `new Boolean(..)`...); `Integer.valueOf(..)` và autoboxing tái sử dụng object cache cho -128 tới 127. Dù vậy, vẫn luôn so wrapper bằng `equals`.

Ngoài `IntStream`, vòng lặp nóng có thể dùng thư viện collection cho primitive.
::::

::::deep[BigInteger và BigDecimal: API, mod và remainder, ba bẫy]
`long` chỉ tới khoảng 9,2 × 10¹⁸ và `double` không chính xác: số nguyên cực lớn dùng `BigInteger`, tiền dùng `BigDecimal`. Bẫy số 1: `new BigDecimal(0.1)` ra `0.1000000000000000055...`; `2.0.equals(2.00)` là `false`.

| Class | Bên trong | Dùng cho |
| --- | --- | --- |
| **`BigInteger`** | Số nguyên độ lớn tuỳ ý, chỉ giới hạn bởi bộ nhớ | Mật mã (RSA), giai thừa lớn, ID cực lớn |
| **`BigDecimal`** | Unscaled value (`BigInteger`) + `scale` (số chữ số sau dấu phẩy) | **Chuẩn để tính tiền** |

Cả hai bất biến: `add`, `subtract`, `multiply`, `divide`, `remainder`/`mod`, `pow` trả object mới, phải gán lại.

```java
BigInteger big = BigInteger.TWO.pow(100);                 // 1267650600228229401496703205376
BigInteger r = new BigInteger("123456789123456789").mod(BigInteger.valueOf(97));

BigInteger[] qr = BigInteger.valueOf(17).divideAndRemainder(BigInteger.valueOf(5));   // [3, 2]: thương và dư trong một lần chia
BigInteger p = BigInteger.probablePrime(64, new SecureRandom());   // số nguyên tố ngẫu nhiên 64 bit (xác suất sai cực nhỏ)
BigInteger next = BigInteger.valueOf(100).nextProbablePrime();      // 101

BigDecimal price = new BigDecimal("19.99");               // tạo từ String
BigDecimal qty = BigDecimal.valueOf(3);
BigDecimal total = price.multiply(qty);                    // 59.97
total = total.add(new BigDecimal("0.03"));                 // 60.00 (phải gán lại vì bất biến)
```

:::pitfall[`BigInteger.remainder` giữ dấu số bị chia, còn `mod` luôn không âm]{level=mid}
`-7 remainder 5` là `-2` (giống `%`); `-7 mod 5` là `3`, luôn trong `[0, m)` (giống `Math.floorMod(-7, 5)`). Shard index hay chỉ số vòng tròn từ số có thể âm: dùng `mod`.
:::

:::pitfall[`BigDecimal`: constructor `double`, `equals` và `compareTo`, chia không có scale]{level=senior}
```java
new BigDecimal(0.1);          // 0.1000000000000000055511151231257827021181583404541015625  (SAI)
new BigDecimal("0.1");        // 0.1  (đúng)
BigDecimal.valueOf(0.1);      // 0.1  (đúng: đi qua Double.toString)

new BigDecimal("2.0").equals(new BigDecimal("2.00"));          // false: equals so sánh cả scale
new BigDecimal("2.0").compareTo(new BigDecimal("2.00")) == 0;  // true: so sánh giá trị thì dùng compareTo

BigDecimal.ONE.divide(new BigDecimal("3"));                    // ArithmeticException: số thập phân vô hạn
BigDecimal.ONE.divide(new BigDecimal("3"), 4, RoundingMode.HALF_UP);   // 0.3333
```

Tạo từ `String` hoặc `valueOf`, **không dùng constructor nhận `double`**; chia luôn kèm scale và `RoundingMode` (hoặc `MathContext`); so giá trị bằng `compareTo`.
:::
::::

::::deep[Làm tròn: HALF_UP hay HALF_EVEN, BigDecimal hay long]
:::tradeoff[Tiền: `HALF_UP` hay `HALF_EVEN`, `BigDecimal` hay `long` theo đơn vị nhỏ nhất]{level=senior}
| Lựa chọn | Khi nào |
| --- | --- |
| `HALF_UP` | Làm tròn thông thường |
| `HALF_EVEN` (kiểu ngân hàng) | Tổng hợp nhiều số: giảm sai lệch tích luỹ |
| `BigDecimal` | Chính xác, nhưng chậm và dài dòng |
| `long` theo đơn vị nhỏ nhất (cent, đồng) | Nhanh hơn, nhưng tự lo làm tròn và đơn vị tiền tệ |

Cột DB là `NUMERIC(19, 4)` hoặc tương tự, **không dùng `FLOAT`**.
:::

Còn phải chọn làm tròn **ở đâu**: VAT 10% trên ba dòng 333.333đ, làm tròn từng dòng rồi cộng được 99.999đ, làm tròn VAT của tổng được 100.000đ.
::::

::::deep[Làm tròn tiền và BigDecimal trong hệ thống thật]
- `mod` với modulus âm ném `ArithmeticException: BigInteger: modulus not positive`.
- Hệ quả của `equals` so cả scale: làm key của `HashMap`/`HashSet` thì `2.0` và `2.00` là hai key khác nhau; có thể gọi `stripTrailingZeros()` trước.
- Bài [Đặt vé máy bay: booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su) (pitfall "tổng các dòng VAT đã làm tròn khác VAT của tổng") giải thích vì sao 1 đồng lệch đó làm đối soát báo lỗi hàng ngày, và cách chốt một quy tắc làm tròn duy nhất.
- Áp dụng trong Spring: [bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) lưu tiền bằng `BigDecimal`, chụp giá vào từng dòng đơn lúc đặt và tính tổng đơn từ các dòng ở đúng một chỗ.
::::

::::deep[String, StringBuilder và StringBuffer]
Method "sửa" của `String` (`concat`, `replace`, `toUpperCase`, `substring`...) trả chuỗi mới; sửa nhiều lần thì dùng `StringBuilder`.

| Vì sao `String` bất biến | Lý do |
| --- | --- |
| **String pool** | Literal giống nhau dùng chung một object; chỉ an toàn khi không ai sửa được |
| **Bảo mật** | Đường dẫn file, URL, tên class đã truyền đi thì không bị sửa ngầm |
| **Thread-safe**, **cache được hash** | Chuỗi là key tốt cho `HashMap` |

```java
String s1 = "hi";
String s2 = "hi";                 // cùng object trong pool với s1
String s3 = new String("hi");     // object mới trên heap
s1 == s2;          // true
s1 == s3;          // false
s1.equals(s3);     // true: luôn dùng equals để so sánh chuỗi
s1 == s3.intern(); // true: intern() trả về bản trong pool
```

**`StringBuilder`** sửa tại chỗ một mảng ký tự bên trong; method trả về chính `sb` nên gọi nối tiếp được.

```java
StringBuilder sb = new StringBuilder("abc");
sb.reverse().insert(0, '>').append(42);   // ">cba42": các method trả về chính sb nên gọi nối tiếp được
String result = sb.toString();

StringBuilder hello = new StringBuilder("Hello, World");
hello.deleteCharAt(5);           // "Hello World": xoá một ký tự theo vị trí
hello.replace(0, 5, "Hi");       // "Hi World": thay đoạn [0, 5), cận cuối không tính
hello.replace(2, 100, "!");      // "Hi!": end vượt quá độ dài thì được cắt về length()
```

:::tradeoff[`String`, `StringBuilder` hay `StringBuffer`]{level=mid}
| | `String` | `StringBuilder` | `StringBuffer` |
| --- | --- | --- | --- |
| Thay đổi được | Không | Có | Có |
| Thread-safe | Có (vì bất biến) | Không | Có (các method `synchronized`) |
| Dùng khi | Hầu hết mọi trường hợp | Ghép chuỗi trong vòng lặp | Code cũ; hiếm khi cần tới |

`+` trong một biểu thức đơn lẻ đã được compiler tối ưu; nối trong **vòng lặp** thì mỗi vòng tạo `String` mới và copy lại, nên O(n²):

```java
String csv = "";
for (String id : ids) csv += id + ",";         // O(n²): tạo n chuỗi trung gian

StringBuilder sb = new StringBuilder(ids.size() * 8);
for (String id : ids) sb.append(id).append(','); // O(n)

String joined = String.join(",", ids);           // gọn nhất cho trường hợp này
```
:::
::::

::::deep[Bên trong String: compact strings, string pool trên heap, method mới]
:::til[Compact strings (Java 9) và string pool nằm trên heap]{level=mid}
Từ Java 9, *compact strings* lưu chuỗi chỉ gồm ký tự Latin-1 bằng 1 byte mỗi ký tự thay vì 2, giảm bộ nhớ heap đáng kể. String pool nằm trên heap (từ Java 7), nên được GC dọn như object thường. Method nên biết: `isBlank`, `strip`, `repeat`, `lines` (Java 11), text block `"""` (Java 15), `formatted` (Java 15).
:::

- Method của `StringBuilder`: `append`, `insert`, `delete`, `deleteCharAt`, `replace`, `reverse`, `setCharAt`; mảng bên trong tự nới khi đầy.
- `+` trong một biểu thức: từ Java 9 compiler dùng `invokedynamic` với `StringConcatFactory`.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết code tiền trông gọn và qua được test với số tròn; phần bạn phải tự kiểm là chỗ làm tròn, phần dư và cách so sánh.

**Giao cho AI:** sinh test với giá trị biên (chia 100.000 cho 3, 7, 0; số âm; `null`). Viết property test "tổng các phần bằng tổng ban đầu", chuyển code `double` cũ sang `BigDecimal` rồi để bạn duyệt từng chỗ làm tròn.

**Tự kiểm trong code AI viết:**

- [ ] Không có `new BigDecimal(double)`; giá trị vào từ `String`, `valueOf` hoặc cột `NUMERIC`.
- [ ] Mọi `divide` có scale và `RoundingMode` (hoặc `MathContext`).
- [ ] Làm tròn nằm ở đúng một hàm; `grep -n "setScale\|RoundingMode"` không rải khắp service.
- [ ] Chia đều có xử lý phần dư; có test `sum(parts) == total`.
- [ ] So sánh `BigDecimal` bằng `compareTo`; không dùng `BigDecimal` làm key `HashMap` khi chưa `stripTrailingZeros()`.
- [ ] Không có `==` giữa hai `Integer`/`Long`; không unbox giá trị có thể `null` (map, JPA, JSON).
- [ ] Không `+=` chuỗi trong vòng lặp lớn.

**Prompt mẫu:**

```text
Hàm tính hoá đơn dưới đây dùng BigDecimal.
1. Liệt kê mọi chỗ làm tròn (setScale, divide, RoundingMode) và quy tắc của từng chỗ.
2. Chỉ ra chỗ nào phần dư có thể mất hoặc bị nhân đôi khi chia đều.
3. Chỉ ra mọi phép so sánh BigDecimal, Integer, Long và cho biết cái nào so địa chỉ hay so scale.
4. Viết test JUnit với 100000/3, 200000/3 và một dòng có giá null; test phải đỏ với code hiện tại nếu có lỗi.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán trên code tiền: tìm đồng bị mất, chọn kiểu lưu, đọc một sự cố chỉ xảy ra trên production.

### Bài 1: Duyệt hàm chia hoá đơn AI viết

AI sinh hàm chia đều hoá đơn cho `n` người, kèm mô tả "chính xác tới từng đồng vì dùng `BigDecimal` và `HALF_UP`". Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.HALF_UP);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    return parts;
}
```

::::deep[Lời giải Bài 1: phần dư phải đi đâu đó]
Lỗi: mỗi phần làm tròn độc lập, nên tổng các phần khác tổng ban đầu. `BigDecimal` chính xác, nhưng làm tròn n lần thì sai n lần.

```text
100000 ai=[33333, 33333, 33333] sum=99999   (mất 1 đồng)
200000 ai=[66667, 66667, 66667] sum=200001  (thu thừa 1 đồng)
```

Test chứng minh: với `total` từ 1 tới 1.000.000 và `n` từ 1 tới 10, `assertEquals(0, sum(split(total, n)).compareTo(total))`. Sửa: làm tròn xuống, rồi chia phần dư cho các phần đầu.

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.DOWN);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    BigDecimal rest = total.subtract(share.multiply(BigDecimal.valueOf(n)));
    for (int i = 0; rest.signum() > 0; i++, rest = rest.subtract(BigDecimal.ONE))
        parts[i] = parts[i].add(BigDecimal.ONE);
    return parts;
}
// 100000 fixed=[33334, 33333, 33333] sum=100000
// 200000 fixed=[66667, 66667, 66666] sum=200000
```

Ghi chú senior: ai nhận đồng dư là quyết định nghiệp vụ (người đầu, người trả tiền, hay ngẫu nhiên); hỏi lại thay vì để AI tự chọn. Hàm này giả định `total` không âm và là số nguyên đồng.
::::

### Bài 2: Chọn kiểu lưu tiền cho ví điện tử

Ví hỗ trợ VND (0 chữ số thập phân), USD (2) và BHD (3); có đổi tiền theo tỉ giá 6 chữ số thập phân; 5.000 giao dịch/giây. AI đưa hai phương án: **`long` theo đơn vị nhỏ nhất** và **`BigDecimal` + cột `NUMERIC(19, 4)`**. Chọn một, giải thích, rồi nói điều gì làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
- Số dư và bút toán: `long` theo đơn vị nhỏ nhất của từng loại tiền (lưu kèm mã tiền và số chữ số thập phân), vì chỉ cộng trừ, nhanh, không có scale để nhầm. `long` chứa được ~9,2 × 10¹⁸ đơn vị, dư cho mọi ví.
- Phép đổi tiền: tính bằng `BigDecimal` với tỉ giá đầy đủ, làm tròn **một lần** về đơn vị nhỏ nhất của tiền đích, rồi lưu `long`. Phần chênh làm tròn ghi vào một tài khoản riêng để đối soát.
- `NUMERIC(19, 4)` chung cho mọi loại tiền sai với BHD nếu sau này cần thêm chữ số, và để lọt giá trị lẻ đồng cho VND nếu không ràng buộc.
- Lựa chọn đổi khi: chỉ một loại tiền nhưng nhiều phép thuế, lãi suất phức tạp (chọn `BigDecimal` cả đầu cuối); hoặc team đã có thư viện `Money` (JSR 354 / Moneta) thống nhất.
::::

### Bài 3: Đọc một sự cố

Sau khi mở bán rộng, một số người dùng mở đơn của chính mình nhận `403 Forbidden`. Log: `userId=128 owner=128 allowed=false`, `userId=97 owner=97 allowed=true`. Test tích hợp với 50 user mẫu đều xanh. Code kiểm quyền: `if (order.getUserId() == currentUser.getId())`, cả hai trả về `Long`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: `==` so địa chỉ object. `Long.valueOf` cache -128..127, nên id ≤ 127 tình cờ cùng object; từ 128 trở đi là hai object khác nhau.

```text
Long 127 == 127 -> true
Long 128 == 128 -> false
128.equals(128) -> true
```

- 15 phút: hotfix đổi thành `Objects.equals(a, b)` (an toàn cả khi một bên `null`), deploy; kiểm log `allowed=false` giảm về 0.
- Sửa gốc: `grep -rn " == .*getId()"` tìm chỗ tương tự; bật rule của static analysis (SpotBugs `RC_REF_COMPARISON`, IntelliJ "Number comparison using ==") trong CI; test dữ liệu mẫu dùng id lớn hơn 127.
::::

::::deep[Bài luyện API: gọi method của wrapper, String, StringBuilder, BigInteger, BigDecimal (JDK 21)]
**Đề:** viết một đoạn code gọi các method tiêu biểu của từng class và in kết quả, để tự kiểm tra cache, cơ số, `mod`, làm tròn tiền.

```java
// Wrapper
int n = Integer.parseInt("2024");
Integer cached1 = 100, cached2 = 100;
System.out.println(cached1 == cached2);                    // true (nằm trong cache)
System.out.println(Integer.valueOf(1000).equals(1000));    // true
System.out.println(Integer.toHexString(255) + " " + Long.MAX_VALUE + " " + Character.toUpperCase('a'));
System.out.println(Integer.compare(3, 7) + " " + Integer.sum(3, 7) + " " + Integer.bitCount(7));
System.out.println(Integer.valueOf(1000).doubleValue() + " " + Double.valueOf(9.75).intValue());   // 1000.0 9
System.out.println(Integer.parseInt("777", 8) + " " + Integer.toString(255, 16) + " " + Integer.MIN_VALUE);   // 511 ff -2147483648

// String
String s = "  Backend Java  ";
System.out.println(s.strip().toLowerCase().replace("java", "Spring"));   // "backend Spring"
System.out.println("a,b,,c".split(",").length);           // 4
System.out.println("ha".repeat(3) + " " + "abc".contains("b") + " " + "abc".indexOf('c'));
System.out.println(String.join("-", List.of("2026", "11", "17")));       // 2026-11-17
System.out.println("Xin chào %s, bạn %d tuổi".formatted("Vinh", 28));

// StringBuilder
StringBuilder sb = new StringBuilder();
for (int i = 1; i <= 5; i++) sb.append(i).append(i < 5 ? "," : "");
sb.insert(0, '[').append(']');
System.out.println(sb + " " + sb.length() + " " + sb.reverse());         // [1,2,3,4,5] 11 ]5,4,3,2,1[
sb.reverse().deleteCharAt(0).replace(sb.length() - 1, sb.length(), "");
System.out.println(sb);                                                   // 1,2,3,4,5

// BigInteger: 30! vượt xa long
BigInteger fact = BigInteger.ONE;
for (int i = 2; i <= 30; i++) fact = fact.multiply(BigInteger.valueOf(i));
System.out.println(fact + " " + fact.bitLength() + " bits " + BigInteger.valueOf(97).isProbablePrime(20));
BigInteger[] qr = fact.divideAndRemainder(BigInteger.valueOf(1_000_000_007));
System.out.println(qr[1] + " " + BigInteger.valueOf(-7).mod(BigInteger.valueOf(5)) + " " + BigInteger.valueOf(1000).nextProbablePrime());   // 109361473 3 1009

// BigDecimal: tính tiền
BigDecimal price = new BigDecimal("199000");
BigDecimal vat = price.multiply(new BigDecimal("0.08")).setScale(0, RoundingMode.HALF_UP);
BigDecimal perPerson = price.add(vat).divide(BigDecimal.valueOf(3), 0, RoundingMode.HALF_EVEN);
System.out.println(vat + " " + price.add(vat) + " " + perPerson);        // 15920 214920 71640
System.out.println(new BigDecimal("1.10").stripTrailingZeros().toPlainString());   // 1.1
```
::::

## Ghi nhớ

- [ ] Giải thích được vì sao `0.1 + 0.2` khác `0.3` ở mọi ngôn ngữ dùng IEEE 754, và chọn `long` hay `BigDecimal` cho tiền.
- [ ] Viết đúng phép chia `BigDecimal`; giải thích `equals` khác `compareTo` thế nào.
- [ ] Chốt làm tròn ở dòng hay ở tổng; chia đều không mất đồng nào.
- [ ] Phân biệt `BigInteger.mod` và `remainder`; biết dùng cái nào cho shard index.
- [ ] Giải thích được vì sao `Integer a = 127, b = 127; a == b` là `true` mà với 128 là `false`; biết chỗ unbox `null` hay xảy ra (map, JPA, JSON).
- [ ] Giải thích được vì sao nối chuỗi trong vòng lặp là O(n²) và khi nào `+` vẫn ổn.
- [ ] Duyệt code tiền AI viết theo checklist ở mục 5 và đòi test `sum(parts) == total`.

Tham khảo (kiểm tháng 11/2026): [Javadoc `BigDecimal` (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html), [JEP 390 cảnh báo cho value-based class](https://openjdk.org/jeps/390), [JEP 254 compact strings](https://openjdk.org/jeps/254), [JEP 280 nối chuỗi bằng `invokedynamic`](https://openjdk.org/jeps/280).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| boxing / unboxing | /ˈbɑːksɪŋ/ | đóng gói / mở gói primitive | "Unboxing a null Integer throws a NullPointerException." |
| arbitrary precision | /ˈɑːrbɪtreri prɪˈsɪʒn/ | độ chính xác tuỳ ý | "BigDecimal gives arbitrary precision for monetary values." |
| rounding mode | /ˈraʊndɪŋ moʊd/ | chế độ làm tròn | "We use HALF_EVEN as the rounding mode for aggregated reports." |
| string pool | /strɪŋ puːl/ | vùng chứa chuỗi dùng chung | "String literals are interned in the string pool." |
| mutable | /ˈmjuːtəbl/ | thay đổi được | "StringBuilder is mutable and not thread-safe." |
| radix | /ˈreɪdɪks/ | cơ số (2, 8, 16...) | "parseInt takes an optional radix, so I can parse hex without a regex." |
| deprecated for removal | /ˈdeprəkeɪtɪd/ | bị đánh dấu sẽ xoá | "The wrapper constructors are deprecated for removal, so we use valueOf." |
| immutable | /ɪˈmjuːtəbl/ | bất biến | "Wrappers are immutable, so `x++` on an Integer creates a new object." |
| unscaled value | /ʌnˈskeɪld/ | phần số nguyên bên trong BigDecimal | "A BigDecimal is an unscaled BigInteger plus a scale." |
