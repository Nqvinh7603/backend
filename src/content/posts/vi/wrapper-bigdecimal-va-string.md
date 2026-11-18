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

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. UML, quan hệ giữa class](/posts/lap-trinh-huong-doi-tuong-phan-2) · **6. Wrapper, BigDecimal, String**

Phần này nói về vài class "nền" mà backend Java dùng hằng ngày nhưng hay dùng sai: wrapper class và autoboxing (cache, `==`, unbox `null`), `BigInteger` và `BigDecimal` (số cực lớn, tiền), và cặp `String` / `StringBuilder`. Mọi thứ ở đây đều là class bất biến hoặc có lý do rõ ràng để không bất biến, nên nên đọc [phần 2 về object bất biến](/posts/bat-bien-equals-hashcode-va-final) trước. Thiết kế quan hệ giữa các class bằng UML nằm ở [phần 5](/posts/lap-trinh-huong-doi-tuong-phan-2).

## 1. Wrapper class

Kiểu nguyên thuỷ không phải object, nên không dùng được ở những chỗ cần object: generics (`List<int>` không hợp lệ), giá trị `null`, các method tiện ích. Mỗi kiểu nguyên thuỷ có một **wrapper class** tương ứng:

| Primitive | Wrapper | | Primitive | Wrapper |
| --- | --- | --- | --- | --- |
| `byte` | `Byte` | | `float` | `Float` |
| `short` | `Short` | | `double` | `Double` |
| `int` | `Integer` | | `char` | `Character` |
| `long` | `Long` | | `boolean` | `Boolean` |

Bảng ánh xạ trong slide bị sai: thiếu dòng `int`, và ghi `long → Integer`. Đúng là `int → Integer`, `long → Long` như bảng trên.

- Wrapper là class **bất biến** và `final`.
- **Autoboxing / unboxing:** compiler tự chuyển đổi `int ↔ Integer`. `Integer c = a + b;` chạy được vì `a` và `b` được unbox thành `int`, cộng lại, rồi kết quả được box ngược thành `Integer`.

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

Ba cái bẫy production:

:::pitfall[Wrapper: `==`, unbox `null` và chi phí boxing gây lỗi production]{level=mid}
1. **`==` trên wrapper (`Integer`, `Long`...):** `Integer.valueOf` cache các giá trị từ -128 tới 127. `Integer x = 127, y = 127; x == y` cho ra `true`, nhưng với 128 thì cho ra `false`. Luôn dùng `equals`.
2. **Unbox `null` sẽ ném `NullPointerException`:** `Integer count = map.get("x"); int c = count;` sẽ nổ nếu key không có trong map. Kiểu trả về `Integer` từ JPA hay JSON có thể là `null`.
3. **Chi phí:** `Long sum = 0L; for (...) sum += i;` tạo ra hàng triệu object `Long`. Trong vòng lặp nóng hãy dùng primitive, dùng `IntStream`, hoặc dùng thư viện collection cho primitive.
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo vị trí, không theo giá trị]{level=junior}
Bẫy overload khi có autoboxing: với `List<Integer>`, `list.remove(1)` xoá phần tử ở **vị trí** 1, còn `list.remove(Integer.valueOf(1))` xoá **giá trị** 1.
:::

### API chung của các wrapper số

Các wrapper số (`Byte`, `Short`, `Integer`, `Long`, `Float`, `Double`) đều kế thừa `java.lang.Number` và implement `Comparable`, nên có chung một bộ method:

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
Sơ đồ UML của `Integer` và `Double` trong slide liệt kê `Double.valueOf(String, int radix)` và `Double.parseDouble(String, int radix)`. Hai method này không có trong JDK: overload nhận cơ số chỉ có ở các wrapper số nguyên (`Byte`, `Short`, `Integer`, `Long`). `Double.parseDouble` chỉ nhận chuỗi thập phân hoặc chuỗi hex dạng `"0x1p4"` (giá trị 16.0).
:::

:::pitfall[`new Integer(...)` đã deprecated để xoá: dùng `Integer.valueOf` hoặc autoboxing]{level=mid}
Slide (lấy từ sách của Liang) coi `Integer x = new Integer(2)` tương đương `Integer x = 2`, và `int i = new Integer(1)` tương đương `int i = 1`. Hai điểm cần sửa:

- Constructor của mọi wrapper (`new Integer(..)`, `new Long(..)`, `new Double(..)`, `new Boolean(..)`...) bị `@Deprecated` từ Java 9 và bị đánh dấu `forRemoval = true` từ Java 16 (JEP 390). Code mới dùng `Integer.valueOf(..)` hoặc autoboxing, vì chúng tái sử dụng object cache cho -128 tới 127.
- Hai cách không hoàn toàn tương đương: `new Integer(2) == new Integer(2)` là `false` (luôn tạo object mới), còn `Integer.valueOf(2) == Integer.valueOf(2)` là `true` (cùng object trong cache). Dù vậy, vẫn luôn so sánh wrapper bằng `equals`.
:::

:::til[Cache của `Integer` có thể nới rộng bằng `-XX:AutoBoxCacheMax`]{level=senior}
Mặc định `Integer.valueOf` cache các giá trị từ -128 tới 127, và JLS chỉ bắt buộc đúng khoảng này. Với HotSpot, cờ `-XX:AutoBoxCacheMax=<n>` nới cận trên của cache cho riêng `Integer` (`Long`, `Short`, `Byte` vẫn cố định -128..127). Đây là lý do thêm để không bao giờ dựa vào `==` trên wrapper: kết quả có thể đổi theo cờ JVM.
:::

## 2. BigInteger và BigDecimal

`long` chỉ tới khoảng 9,2 × 10¹⁸, còn `double` thì không chính xác. Khi cần số nguyên cực lớn hoặc số thập phân chính xác tuyệt đối, ta dùng:

- **`BigInteger`**: số nguyên có độ lớn tuỳ ý (về lý thuyết bị giới hạn bởi bộ nhớ). Dùng cho mật mã (RSA), giai thừa lớn, ID cực lớn.
- **`BigDecimal`**: số thập phân chính xác, gồm một `BigInteger` (unscaled value) và một `scale` (số chữ số sau dấu phẩy). Đây là **chuẩn để tính tiền**.

Cả hai đều bất biến, và phép tính dùng method (`add`, `subtract`, `multiply`, `divide`, `remainder`/`mod`, `pow`) thay vì toán tử.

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
Với `BigInteger`, `remainder` giống toán tử `%` của Java: kết quả mang dấu của số bị chia, nên `-7 remainder 5` là `-2`. Còn `mod` là phép đồng dư toán học, luôn trả về số trong khoảng `[0, m)`: `-7 mod 5` là `3` (giống `Math.floorMod(-7, 5)`). `mod` cũng đòi modulus dương: `mod` với số âm ném `ArithmeticException: BigInteger: modulus not positive`. Khi tính chỉ số vòng tròn hay băm phân vùng (sharding) từ một số có thể âm thì dùng `mod`, không dùng `remainder`.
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

- Luôn tạo từ `String` hoặc dùng `valueOf`, **không dùng constructor nhận `double`**.
- Phép chia luôn phải chỉ rõ scale và `RoundingMode` (hoặc một `MathContext`).
- So sánh giá trị bằng `compareTo`. Hệ quả: `BigDecimal` làm key của `HashMap`/`HashSet` có thể gây bất ngờ, vì `2.0` và `2.00` bị coi là hai key khác nhau. Có thể gọi `stripTrailingZeros()` trước.
:::

:::tradeoff[Tiền: `HALF_UP` hay `HALF_EVEN`, `BigDecimal` hay `long` theo đơn vị nhỏ nhất]{level=senior}
- Quy ước làm tròn tiền phải theo nghiệp vụ: `HALF_UP` là cách làm tròn thông thường, `HALF_EVEN` (làm tròn kiểu ngân hàng) giảm sai lệch tích luỹ khi tổng hợp nhiều số. Cột DB tương ứng là `NUMERIC(19, 4)` hoặc tương tự, **không dùng `FLOAT`**.
- Lưu tiền bằng `BigDecimal` thì chính xác nhưng chậm và dài dòng. Một cách khác là lưu tiền bằng `long` theo đơn vị nhỏ nhất (cent, đồng): nhanh hơn, nhưng phải tự quản lý chuyện làm tròn và đơn vị tiền tệ.
:::

Chọn đúng `RoundingMode` chưa đủ; còn phải chọn làm tròn **ở đâu**. VAT 10% trên ba dòng 333.333đ: làm tròn VAT từng dòng rồi cộng được 99.999đ, làm tròn VAT của tổng được 100.000đ. Pitfall "tổng các dòng VAT đã làm tròn khác VAT của tổng" trong bài [Đặt vé máy bay: booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su) giải thích vì sao 1 đồng lệch đó làm đối soát báo lỗi hàng ngày, và cách chốt một quy tắc làm tròn duy nhất.

## 3. String, StringBuilder (và StringBuffer)

**`String` bất biến.** Mọi method "sửa" chuỗi (`concat`, `replace`, `toUpperCase`, `substring`...) đều trả về **chuỗi mới**, chuỗi cũ giữ nguyên. Lý do thiết kế như vậy:

- **String pool:** các literal giống nhau dùng chung một object, nhờ vậy tiết kiệm bộ nhớ. Việc chia sẻ này chỉ an toàn khi chuỗi không bị sửa được.
- **Bảo mật:** đường dẫn file, URL, tên class được truyền đi rồi thì không ai sửa được nữa.
- **Thread-safe** và **cache được hash**, nên chuỗi là loại key rất tốt cho `HashMap`.

```java
String s1 = "hi";
String s2 = "hi";                 // cùng object trong pool với s1
String s3 = new String("hi");     // object mới trên heap
s1 == s2;          // true
s1 == s3;          // false
s1.equals(s3);     // true: luôn dùng equals để so sánh chuỗi
s1 == s3.intern(); // true: intern() trả về bản trong pool
```

**`StringBuilder`** là chuỗi **có thể thay đổi**: các method `append`, `insert`, `delete`, `deleteCharAt`, `replace`, `reverse`, `setCharAt` sửa trực tiếp trên một mảng ký tự bên trong, và mảng này tự nới khi đầy.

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

**Khi nào cần `StringBuilder`?** Nối chuỗi bằng `+` trong một biểu thức đơn lẻ thì không sao: compiler đã tối ưu (từ Java 9 dùng `invokedynamic` với `StringConcatFactory`). Nhưng nối chuỗi trong **vòng lặp** thì mỗi vòng tạo ra một `String` mới và copy lại toàn bộ nội dung cũ, nên độ phức tạp là O(n²):

```java
String csv = "";
for (String id : ids) csv += id + ",";         // O(n²): tạo n chuỗi trung gian

StringBuilder sb = new StringBuilder(ids.size() * 8);
for (String id : ids) sb.append(id).append(','); // O(n)

String joined = String.join(",", ids);           // gọn nhất cho trường hợp này
```
:::

:::til[Compact strings (Java 9) và string pool nằm trên heap]{level=mid}
Một vài chi tiết bên trong của `String`: từ Java 9, *compact strings* lưu chuỗi chỉ gồm ký tự Latin-1 bằng 1 byte cho mỗi ký tự thay vì 2 byte, giúp giảm bộ nhớ heap đáng kể. String pool nằm trên heap (từ Java 7), nên được GC dọn như object bình thường. Các method nên biết: `isBlank`, `strip`, `repeat`, `lines` (Java 11), text block `"""` (Java 15), `formatted` (Java 15).
:::

## Bài tập

Code đã chạy thử trên JDK 21.

### 1. Viết code dùng các method của wrapper, String, StringBuilder, BigInteger, BigDecimal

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

## Câu hỏi phỏng vấn

### Junior

:::interview[Wrapper class là gì? Autoboxing là gì?]{level=junior}
Wrapper là class bọc một giá trị primitive (`Integer` bọc `int`...) để dùng được ở những chỗ cần object, như generics hay giá trị `null`. Autoboxing/unboxing là compiler tự chuyển đổi qua lại giữa primitive và wrapper, bên dưới là các lời gọi `valueOf()` và `intValue()`.
:::

:::interview[Vì sao String bất biến?]{level=junior}
Để dùng chung được trong string pool, để an toàn khi làm tham số nhạy cảm (đường dẫn, URL, tên class), để thread-safe, và để cache được hash, nhờ vậy chuỗi là key tốt cho `HashMap`.
:::

### Mid

:::interview[String, StringBuilder và StringBuffer khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
`String` bất biến. `StringBuilder` thay đổi được nhưng không thread-safe, nhanh. `StringBuffer` thay đổi được và thread-safe nhờ `synchronized`, nên chậm hơn và hiếm khi cần. Ghép chuỗi trong vòng lặp thì dùng `StringBuilder` (hoặc `String.join`, `Collectors.joining`). Nối trong một biểu thức đơn lẻ thì dùng `+` vì compiler đã tối ưu.
:::

:::interview[`Integer a = 1000, b = 1000; a == b` cho kết quả gì? Còn `int c = mapOfInteger.get("missing");` thì sao?]{level=mid}
Câu đầu cho `false`, vì 1000 nằm ngoài cache -128 tới 127 nên là hai object khác nhau. Câu sau ném `NullPointerException`, vì unbox giá trị `null`.
:::

:::interview[Vì sao không dùng `double` để tính tiền? Dùng `BigDecimal` thế nào cho đúng?]{level=mid}
`double` là số nhị phân, không biểu diễn chính xác được 0,1, nên sai số tích luỹ dần. Với `BigDecimal`: tạo từ `String` hoặc `valueOf`, phép chia phải chỉ rõ scale và `RoundingMode`, so sánh bằng `compareTo` (vì `equals` so cả scale), thống nhất quy tắc làm tròn với nghiệp vụ, và cột DB dùng kiểu `NUMERIC`/`DECIMAL`.
:::

:::interview[`new Integer(5)` và `Integer.valueOf(5)` khác nhau thế nào? Vì sao constructor của wrapper bị deprecated?]{level=mid}
`new Integer(5)` luôn tạo object mới; `Integer.valueOf(5)` trả về object có sẵn trong cache (-128 tới 127), nên tiết kiệm bộ nhớ và `==` giữa hai lần gọi cho `true`. Constructor bị deprecated từ Java 9 và đánh dấu xoá từ Java 16, vì nó buộc phải tạo object mới mỗi lần, cản trở cache và cản trở hướng biến wrapper thành value class (Project Valhalla), nơi "danh tính" của object không còn ý nghĩa. Dùng `valueOf`, `parseInt` hoặc autoboxing.
:::

:::interview[`BigInteger.remainder` và `BigInteger.mod` khác nhau ra sao?]{level=mid}
`remainder` cho kết quả mang dấu của số bị chia, giống `%`: `-7 remainder 5 = -2`. `mod` luôn trả về số không âm trong `[0, m)`: `-7 mod 5 = 3`, và ném `ArithmeticException` nếu modulus không dương. Cần cả thương và dư thì dùng `divideAndRemainder`, chỉ chia một lần.
:::

### Senior

:::interview[`BigDecimal` dùng làm key trong HashMap hoặc HashSet có vấn đề gì?]{level=senior}
`equals`/`hashCode` tính cả scale, nên `2.0` và `2.00` là hai key khác nhau, trong khi `compareTo` lại coi chúng bằng nhau. `TreeMap` dùng `compareTo` nên gộp chúng làm một; `HashMap` thì không. Cách xử lý: chuẩn hoá bằng `stripTrailingZeros()` hoặc `setScale` cố định trước khi dùng làm key, hoặc dùng `TreeMap`.
:::

:::interview[Bạn nối chuỗi để build một file CSV vài triệu dòng. Có những lưu ý gì về hiệu năng và bộ nhớ?]{level=senior}
Không dùng `+=` trong vòng lặp (O(n²)). Ngay cả `StringBuilder` cho cả file cũng có thể giữ hàng trăm MB trên heap. Tốt hơn là stream thẳng ra `BufferedWriter` hoặc thẳng vào response output stream, ghi từng dòng; đặt sẵn capacity hợp lý cho `StringBuilder` của từng dòng; chú ý escape ký tự đặc biệt của CSV và chỉ rõ UTF-8. Nếu export qua HTTP thì dùng streaming response để không chặn bộ nhớ và không bị timeout.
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
