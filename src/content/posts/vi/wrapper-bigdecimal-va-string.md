---
title: "Lập trình hướng đối tượng: wrapper class, BigInteger/BigDecimal và String"
description: "Wrapper class và autoboxing, API chung của wrapper số, constructor wrapper đã deprecated, BigInteger/BigDecimal để tính tiền, String bất biến và StringBuilder."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [wrapper-class, autoboxing, biginteger, bigdecimal, stringbuilder]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · **5. Wrapper, BigDecimal, String**

Bài này nói về ba nhóm class "nền" mà backend Java dùng hằng ngày nhưng hay dùng sai: wrapper class, `BigInteger`/`BigDecimal` và `String`/`StringBuilder`. Đọc xong, bạn tránh được các bẫy `==`, unbox `null`, tính tiền sai và nối chuỗi O(n²). Nên đọc trước [phần 2 về object bất biến](/posts/bat-bien-equals-hashcode-va-final).

:::summary
- Wrapper (`Integer`, `Long`...) bọc primitive để dùng được trong generics và nhận `null`. Wrapper bất biến và `final`.
- `Integer.valueOf` cache -128..127, nên `==` chỉ "tình cờ" đúng trong khoảng đó. Luôn so wrapper bằng `equals`.
- Unbox `null` ném `NullPointerException`. `new Integer(..)` đã deprecated để xoá: dùng `valueOf` hoặc autoboxing.
- Tiền dùng `BigDecimal` tạo từ `String`, chia luôn kèm scale + `RoundingMode`, so sánh bằng `compareTo`.
- `BigInteger.mod` luôn không âm, `remainder` giữ dấu số bị chia (giống `%`).
- `String` bất biến; nối chuỗi trong vòng lặp là O(n²), dùng `StringBuilder` hoặc `String.join`.
- Bẫy số 1: `new BigDecimal(0.1)` ra `0.1000000000000000055...`, và `2.0.equals(2.00)` là `false`.

**Hình dung:** wrapper là cái hộp đựng một con số. Hai hộp giống nhau chưa chắc là cùng một hộp (`==`), và hộp rỗng (`null`) mà mở ra thì nổ.
:::

**Sơ đồ tóm tắt:**

```mermaid
mindmap
  root((Wrapper, BigDecimal, String))
    Wrapper
      So bằng equals
      Cache từ -128 đến 127
      Unbox null ném NPE
    BigDecimal cho tiền
      Tạo từ String
      Chia kèm scale, RoundingMode
      So bằng compareTo
    String bất biến
      Vòng lặp dùng StringBuilder
```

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

## 1. Wrapper class

**Ý chính:** primitive không phải object, nên mỗi primitive có một wrapper class để dùng ở chỗ cần object. Compiler tự chuyển qua lại (autoboxing), và chính sự tự động này sinh ra ba bẫy: `==`, unbox `null` và chi phí tạo object.

Chỗ cần object mà primitive không vào được: generics (`List<int>` không hợp lệ), giá trị `null`, các method tiện ích.

| Primitive | Wrapper | | Primitive | Wrapper |
| --- | --- | --- | --- | --- |
| `byte` | `Byte` | | `float` | `Float` |
| `short` | `Short` | | `double` | `Double` |
| `int` | `Integer` | | `char` | `Character` |
| `long` | `Long` | | `boolean` | `Boolean` |

Bảng ánh xạ trong slide bị sai: thiếu dòng `int`, và ghi `long → Integer`. Đúng là `int → Integer`, `long → Long` như bảng trên.

- Wrapper là class **bất biến** và `final`.
- **Autoboxing / unboxing** (compiler tự đổi `int ↔ Integer`): `Integer c = a + b;` chạy được vì `a`, `b` được unbox thành `int`, cộng, rồi kết quả được box lại.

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
1. **`==` trên wrapper:** `Integer.valueOf` cache -128 tới 127. `Integer x = 127, y = 127; x == y` là `true`, với 128 thì `false`. Luôn dùng `equals`.
2. **Unbox `null` ném `NullPointerException`:** `Integer count = map.get("x"); int c = count;` nổ nếu key không có. `Integer` từ JPA hay JSON có thể là `null`.
3. **Chi phí:** `Long sum = 0L; for (...) sum += i;` tạo hàng triệu object `Long`. Vòng lặp nóng thì dùng primitive, `IntStream` hoặc thư viện collection cho primitive.
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo vị trí, không theo giá trị]{level=junior}
Bẫy overload khi có autoboxing: `list.remove(1)` xoá phần tử ở **vị trí** 1, còn `list.remove(Integer.valueOf(1))` xoá **giá trị** 1.
:::

:::pitfall[`new Integer(...)` đã deprecated để xoá: dùng `Integer.valueOf` hoặc autoboxing]{level=mid}
Slide (lấy từ sách của Liang) coi `Integer x = new Integer(2)` tương đương `Integer x = 2`, và `int i = new Integer(1)` tương đương `int i = 1`. Hai điểm cần sửa:

- Constructor của mọi wrapper (`new Integer(..)`, `new Long(..)`, `new Double(..)`, `new Boolean(..)`...) bị `@Deprecated` từ Java 9 và `forRemoval = true` từ Java 16 (JEP 390). Code mới dùng `Integer.valueOf(..)` hoặc autoboxing, vì chúng tái sử dụng object cache cho -128 tới 127.
- Hai cách không tương đương: `new Integer(2) == new Integer(2)` là `false` (luôn tạo object mới), còn `Integer.valueOf(2) == Integer.valueOf(2)` là `true` (cùng object trong cache). Dù vậy, vẫn luôn so wrapper bằng `equals`.
:::

### API chung của các wrapper số

**Ý chính:** các wrapper số (`Byte`, `Short`, `Integer`, `Long`, `Float`, `Double`) đều kế thừa `java.lang.Number` và implement `Comparable`, nên có chung bộ method: hằng `MIN_VALUE`/`MAX_VALUE`, `xxxValue()`, `compare`, `valueOf`/`parseXxx`. Overload nhận cơ số (radix) chỉ có ở wrapper số **nguyên**.

Hai điểm hay nhầm: `Double.MIN_VALUE` là số **dương** nhỏ nhất, và thu hẹp kiểu (`byteValue()`, `intValue()`) cắt bit hoặc bỏ phần thập phân mà không báo lỗi.

::::deep[Bảng API wrapper số, overload theo cơ số và cache của Integer]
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
Sơ đồ UML của `Integer` và `Double` trong slide liệt kê `Double.valueOf(String, int radix)` và `Double.parseDouble(String, int radix)`. Hai method này không có trong JDK: overload nhận cơ số chỉ có ở `Byte`, `Short`, `Integer`, `Long`. `Double.parseDouble` chỉ nhận chuỗi thập phân hoặc chuỗi hex dạng `"0x1p4"` (giá trị 16.0).
:::

:::til[Cache của `Integer` có thể nới rộng bằng `-XX:AutoBoxCacheMax`]{level=senior}
JLS chỉ bắt buộc cache -128 tới 127. Với HotSpot, cờ `-XX:AutoBoxCacheMax=<n>` nới cận trên của cache cho riêng `Integer` (`Long`, `Short`, `Byte` vẫn cố định -128..127). Thêm lý do để không dựa vào `==` trên wrapper: kết quả có thể đổi theo cờ JVM.
:::
::::

## 2. BigInteger và BigDecimal

**Ý chính:** `long` chỉ tới khoảng 9,2 × 10¹⁸ và `double` không chính xác. Cần số nguyên cực lớn thì dùng `BigInteger`, cần số thập phân chính xác (tiền) thì dùng `BigDecimal`.

- **`BigInteger`**: số nguyên độ lớn tuỳ ý, chỉ giới hạn bởi bộ nhớ. Dùng cho mật mã (RSA), giai thừa lớn, ID cực lớn.
- **`BigDecimal`**: một `BigInteger` (unscaled value, phần số nguyên bên trong) cộng một `scale` (số chữ số sau dấu phẩy). Đây là **chuẩn để tính tiền**.
- Cả hai bất biến; phép tính dùng method (`add`, `subtract`, `multiply`, `divide`, `remainder`/`mod`, `pow`), kết quả phải gán lại.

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
`remainder` giống `%`: `-7 remainder 5` là `-2`. `mod` là đồng dư toán học, luôn trong `[0, m)`: `-7 mod 5` là `3` (giống `Math.floorMod(-7, 5)`). `mod` với modulus âm ném `ArithmeticException: BigInteger: modulus not positive`.

Tính chỉ số vòng tròn hay số phân vùng (shard) từ một số có thể âm thì dùng `mod`.
:::

Những bẫy của `BigDecimal` mà phỏng vấn senior hay hỏi:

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

- Tạo từ `String` hoặc `valueOf`, **không dùng constructor nhận `double`**.
- Phép chia luôn chỉ rõ scale và `RoundingMode` (hoặc một `MathContext`).
- So giá trị bằng `compareTo`. Hệ quả: làm key của `HashMap`/`HashSet` thì `2.0` và `2.00` là hai key khác nhau; có thể gọi `stripTrailingZeros()` trước.
:::

:::tradeoff[Tiền: `HALF_UP` hay `HALF_EVEN`, `BigDecimal` hay `long` theo đơn vị nhỏ nhất]{level=senior}
- Làm tròn theo nghiệp vụ: `HALF_UP` là làm tròn thông thường, `HALF_EVEN` (kiểu ngân hàng) giảm sai lệch tích luỹ khi tổng hợp nhiều số. Cột DB là `NUMERIC(19, 4)` hoặc tương tự, **không dùng `FLOAT`**.
- `BigDecimal` chính xác nhưng chậm và dài dòng. `long` theo đơn vị nhỏ nhất (cent, đồng) nhanh hơn, nhưng phải tự lo làm tròn và đơn vị tiền tệ.
:::

Chọn `RoundingMode` chưa đủ; còn phải chọn làm tròn **ở đâu**. VAT 10% trên ba dòng 333.333đ: làm tròn VAT từng dòng rồi cộng được 99.999đ, làm tròn VAT của tổng được 100.000đ. Bài [Đặt vé máy bay: booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su) (pitfall "tổng các dòng VAT đã làm tròn khác VAT của tổng") giải thích vì sao 1 đồng lệch đó làm đối soát báo lỗi hàng ngày, và cách chốt một quy tắc làm tròn duy nhất.

Áp dụng trong Spring: [bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) lưu tiền bằng `BigDecimal`, chụp giá vào từng dòng đơn lúc đặt và tính tổng đơn từ các dòng ở đúng một chỗ.

## 3. String, StringBuilder (và StringBuffer)

**Ý chính:** `String` bất biến: mọi method "sửa" (`concat`, `replace`, `toUpperCase`, `substring`...) trả về chuỗi mới. Cần sửa nhiều lần, như ghép chuỗi trong vòng lặp, thì dùng `StringBuilder`, một chuỗi sửa được tại chỗ.

Vì sao `String` bất biến:

- **String pool** (vùng các literal giống nhau dùng chung một object): chia sẻ chỉ an toàn khi không ai sửa được chuỗi.
- **Bảo mật:** đường dẫn file, URL, tên class đã truyền đi thì không bị sửa ngầm.
- **Thread-safe** và **cache được hash**, nên chuỗi là key tốt cho `HashMap`.

```java
String s1 = "hi";
String s2 = "hi";                 // cùng object trong pool với s1
String s3 = new String("hi");     // object mới trên heap
s1 == s2;          // true
s1 == s3;          // false
s1.equals(s3);     // true: luôn dùng equals để so sánh chuỗi
s1 == s3.intern(); // true: intern() trả về bản trong pool
```

**`StringBuilder`**: `append`, `insert`, `delete`, `deleteCharAt`, `replace`, `reverse`, `setCharAt` sửa trực tiếp một mảng ký tự bên trong, mảng tự nới khi đầy. Các method trả về chính `sb` nên gọi nối tiếp được.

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

`+` trong một biểu thức đơn lẻ thì không sao: compiler đã tối ưu (từ Java 9 dùng `invokedynamic` với `StringConcatFactory`). Nối trong **vòng lặp** thì mỗi vòng tạo `String` mới và copy lại nội dung cũ, nên O(n²):

```java
String csv = "";
for (String id : ids) csv += id + ",";         // O(n²): tạo n chuỗi trung gian

StringBuilder sb = new StringBuilder(ids.size() * 8);
for (String id : ids) sb.append(id).append(','); // O(n)

String joined = String.join(",", ids);           // gọn nhất cho trường hợp này
```
:::

::::deep[Bên trong String: compact strings, string pool trên heap, method mới]
:::til[Compact strings (Java 9) và string pool nằm trên heap]{level=mid}
Từ Java 9, *compact strings* lưu chuỗi chỉ gồm ký tự Latin-1 bằng 1 byte mỗi ký tự thay vì 2, giảm bộ nhớ heap đáng kể. String pool nằm trên heap (từ Java 7), nên được GC dọn như object thường. Method nên biết: `isBlank`, `strip`, `repeat`, `lines` (Java 11), text block `"""` (Java 15), `formatted` (Java 15).
:::
::::

## Bài tập

Code đã chạy thử trên JDK 21.

### 1. Viết code dùng các method của wrapper, String, StringBuilder, BigInteger, BigDecimal

**Đề:** viết một đoạn code gọi các method tiêu biểu của từng class và in kết quả, để tự kiểm tra cache, cơ số, `mod`, làm tròn tiền.

::::deep[Lời giải Bài 1: code chạy trên JDK 21 kèm output]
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

- Giải thích được vì sao `Integer a = 127, b = 127; a == b` là `true` mà với 128 là `false`.
- Biết chỗ nào unbox `null` có thể xảy ra (map, JPA, JSON) và vì sao `new Integer(..)` bị deprecated.
- Viết đúng phép chia `BigDecimal` và giải thích được `equals` khác `compareTo` thế nào.
- Phân biệt được `BigInteger.mod` và `remainder`, và biết dùng cái nào cho shard index.
- Giải thích được vì sao nối chuỗi trong vòng lặp là O(n²) và khi nào `+` vẫn ổn.

## Câu hỏi phỏng vấn

### Junior

:::interview[Wrapper class là gì? Autoboxing là gì?]{level=junior}
**Wrapper là class bọc một giá trị primitive (`Integer` bọc `int`...); autoboxing/unboxing là compiler tự chuyển qua lại giữa hai dạng.**

Wrapper dùng được ở những chỗ cần object, như generics hay giá trị `null`. Bên dưới, autoboxing là lời gọi `valueOf()`, unboxing là `intValue()`.
:::

:::interview[Vì sao String bất biến?]{level=junior}
**Để dùng chung an toàn trong string pool, để tham số nhạy cảm không bị sửa ngầm, để thread-safe và cache được hash.**

Tham số nhạy cảm là đường dẫn, URL, tên class. Hash được cache nên chuỗi là key tốt cho `HashMap`.
:::

### Mid

:::interview[String, StringBuilder và StringBuffer khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
**`String` bất biến; `StringBuilder` sửa được, không thread-safe, nhanh; `StringBuffer` sửa được, thread-safe nhờ `synchronized`, chậm hơn và hiếm khi cần.**

Ghép chuỗi trong vòng lặp thì dùng `StringBuilder` (hoặc `String.join`, `Collectors.joining`). Nối trong một biểu thức đơn lẻ thì dùng `+` vì compiler đã tối ưu.
:::

:::interview[`Integer a = 1000, b = 1000; a == b` cho kết quả gì? Còn `int c = mapOfInteger.get("missing");` thì sao?]{level=mid}
**Câu đầu cho `false`, câu sau ném `NullPointerException`.**

1000 nằm ngoài cache -128 tới 127 nên `a` và `b` là hai object khác nhau. Câu sau unbox giá trị `null`.
:::

:::interview[Vì sao không dùng `double` để tính tiền? Dùng `BigDecimal` thế nào cho đúng?]{level=mid}
**`double` là số nhị phân, không biểu diễn chính xác được 0,1, nên sai số tích luỹ dần; `BigDecimal` thì chính xác nếu dùng đúng cách.**

- Tạo từ `String` hoặc `valueOf`.
- Phép chia phải chỉ rõ scale và `RoundingMode`.
- So sánh bằng `compareTo` (vì `equals` so cả scale).
- Thống nhất quy tắc làm tròn với nghiệp vụ; cột DB dùng `NUMERIC`/`DECIMAL`.
:::

:::interview[`new Integer(5)` và `Integer.valueOf(5)` khác nhau thế nào? Vì sao constructor của wrapper bị deprecated?]{level=mid}
**`new Integer(5)` luôn tạo object mới; `Integer.valueOf(5)` trả về object có sẵn trong cache (-128 tới 127), nên tiết kiệm bộ nhớ và `==` giữa hai lần gọi cho `true`.**

Constructor bị deprecated từ Java 9 và đánh dấu xoá từ Java 16. Nó buộc tạo object mới mỗi lần, cản trở cache và cản trở hướng biến wrapper thành value class (Project Valhalla), nơi "danh tính" của object không còn ý nghĩa. Dùng `valueOf`, `parseInt` hoặc autoboxing.
:::

:::interview[`BigInteger.remainder` và `BigInteger.mod` khác nhau ra sao?]{level=mid}
**`remainder` mang dấu của số bị chia (giống `%`); `mod` luôn không âm, trong `[0, m)`.**

`-7 remainder 5 = -2`, `-7 mod 5 = 3`. `mod` ném `ArithmeticException` nếu modulus không dương. Cần cả thương và dư thì dùng `divideAndRemainder`, chỉ chia một lần.
:::

:::interview[`new String("abc")` tạo mấy object? String pool nằm ở đâu, khi nào dùng `intern()`?]{level=mid}
**Một hoặc hai `String`: literal `"abc"` nằm trong string pool (chỉ tạo nếu pool chưa có), còn `new` luôn tạo thêm một object riêng trên heap.**

```java
String a = "abc", b = "abc";
String c = new String("abc");
a == b;            // true: cùng một object trong pool
a == c;            // false: c là object riêng
a == c.intern();   // true: intern() trả bản trong pool
```

Từ Java 7 string pool nằm trong heap thường (trước đó ở PermGen), nên được GC dọn. Hằng số lúc compile như `"ab" + "c"` cũng vào pool; nối với biến lúc chạy thì không. `intern()` chỉ đáng dùng khi có rất nhiều chuỗi trùng sống lâu (mã quốc gia đọc từ file lớn) và phải đo trước; với G1 có thể thử `-XX:+UseStringDeduplication`, nó gộp mảng byte bên dưới mà không đổi kết quả `==`.
:::

### Senior

:::interview[`BigDecimal` dùng làm key trong HashMap hoặc HashSet có vấn đề gì?]{level=senior}
**`equals`/`hashCode` tính cả scale, nên `2.0` và `2.00` là hai key khác nhau, trong khi `compareTo` coi chúng bằng nhau.**

`TreeMap` dùng `compareTo` nên gộp chúng làm một; `HashMap` thì không. Cách xử lý: chuẩn hoá bằng `stripTrailingZeros()` hoặc `setScale` cố định trước khi làm key, hoặc dùng `TreeMap`.
:::

:::interview[Bạn nối chuỗi để build một file CSV vài triệu dòng. Có những lưu ý gì về hiệu năng và bộ nhớ?]{level=senior}
**Đừng build cả file trong bộ nhớ: stream từng dòng ra `BufferedWriter` hoặc thẳng vào response output stream.**

- Không dùng `+=` trong vòng lặp (O(n²)). Một `StringBuilder` cho cả file cũng có thể giữ hàng trăm MB trên heap.
- Đặt sẵn capacity hợp lý cho `StringBuilder` của từng dòng.
- Escape ký tự đặc biệt của CSV và chỉ rõ UTF-8.
- Export qua HTTP thì dùng streaming response để không chặn bộ nhớ và không bị timeout.
:::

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

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình. Sách tham khảo của slide: Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (bản 11), nhiều sơ đồ trong slide lấy từ sách này.
