---
title: "Lập trình hướng đối tượng: wrapper class, BigInteger/BigDecimal và String"
description: "Cùng một hoá đơn, giỏ hàng ghi VAT 99.999đ còn kế toán ghi 100.000đ. Từ một đồng lệch đó đi qua cách làm tròn, ba chỗ dễ vấp của BigDecimal, rồi Integer, Long và String khi đem so bằng ==."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [wrapper-class, autoboxing, biginteger, bigdecimal, stringbuilder]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · **5. Wrapper, BigDecimal, String**

:::summary
Tiền để trong `BigDecimal`, hoặc `long` tính theo đồng, đừng để trong `double`. Làm tròn ở một chỗ duy nhất đã thống nhất với kế toán, và khi chia đều thì phải có người nhận phần dư. So hai `BigDecimal` bằng `compareTo`, còn `Integer`, `Long` và `String` thì bằng `equals`.
:::

::::sheet
### Wrapper class và autoboxing trong Java
Primitive không phải object, nên mỗi kiểu có một **wrapper** class để dùng trong generics và nhận `null`. Compiler tự đổi giữa `int` và `Integer`, gọi là **autoboxing**.

| Primitive | Wrapper |
| --- | --- |
| `int` | `Integer` |
| `long` | `Long` |
| `double` | `Double` |
| `char`, `boolean` | `Character`, `Boolean` |

### Lỗi khi so Integer bằng == và khi unbox null
`Integer.valueOf` dùng lại object cho -128 tới 127, nên `==` chỉ tình cờ đúng trong khoảng đó. Unbox `null` thì bị `NullPointerException`.

```java
Integer x = 127, y = 127;  x == y;  // true
Integer a = 128, b = 128;  a == b;  // false
a.equals(b);                        // true
Integer count = map.get("x");
int c = count;          // NPE nếu key không có
list.remove(1);         // xoá vị trí 1, không phải giá trị
```

### Tính tiền bằng BigDecimal
`double` không giữ chính xác được 0,1. `BigDecimal` giữ một số nguyên kèm **scale**, tức số chữ số sau dấu phẩy.

- Tạo từ `String` hoặc `valueOf`, không từ `double`
- Khi chia luôn ghi scale và `RoundingMode`
- So giá trị bằng `compareTo`, vì `equals` so cả scale
- Cột DB dùng `NUMERIC(19, 4)`, không dùng `FLOAT`

### BigInteger: mod khác remainder ở số âm
`BigInteger` chứa số nguyên lớn tuỳ ý. `remainder` giữ dấu số bị chia, còn `mod` luôn nằm trong `[0, m)`.

| Phép | Kết quả |
| --- | --- |
| `-7 remainder 5` | `-2` |
| `-7 mod 5` | `3` |
| `mod` với modulus âm | `ArithmeticException` |

### Nối chuỗi bằng String và StringBuilder
`String` là **immutable** nên nhiều thread dùng chung được. Nối bằng `+` trong vòng lặp tạo chuỗi mới mỗi vòng, tốn O(n²).

```mermaid
flowchart TD
  A{"Ghép chuỗi ở đâu?"} -->|"Một biểu thức"| B["Dùng +, compiler tối ưu"]
  A -->|"Trong vòng lặp"| C["StringBuilder: O(n)"]
  A -->|"Danh sách có dấu phân cách"| D["String.join"]
  A -->|"Nhiều thread sửa chung"| E["StringBuffer, hiếm khi cần"]
```

### Ghi nhớ
- Luôn so wrapper và chuỗi bằng `equals`.
- `new Integer(..)` sẽ bị xoá khỏi Java, hãy dùng `valueOf` hoặc autoboxing.
- `Double.MIN_VALUE` là số dương nhỏ nhất, vẫn lớn hơn 0.
- Tính shard index từ số có thể âm thì dùng `mod`.
### Điểm phỏng vấn
- `Integer a = 1000, b = 1000` thì `a == b` ra gì? → `false`, vì 1000 nằm ngoài cache.
- Vì sao không dùng `double` tính tiền? → Vì nó không giữ chính xác được 0,1.
- Dùng `BigDecimal` làm key `HashMap` thì sao? → `2.0` và `2.00` là hai key khác nhau.
### Lỗi thường gặp
- Viết `new BigDecimal(0.1)` nên nhận về `0.1000000000000000055...`.
- Chia 1 cho 3 bằng `divide` mà không ghi scale, bị `ArithmeticException`.
- Cộng dồn vào biến `Long` trong vòng lặp lớn, tạo hàng triệu object.
::::

::::lab
**Nhiệm vụ:** Chia một đơn mua trả góp của MiniWallet (Phase 6, `bnpl-service`) thành n kỳ đúng đến từng đồng, và giữ hạn mức không bị vượt khi nhiều đơn tới cùng lúc.

**Tự viết:** `Installments.split`, phần giữ hạn mức trong `BnplService.purchase`, test invariant · **Được nhờ agent:** Flyway `V1`, controller.

1. Viết `Installments.split(long total, int n)`: mỗi kỳ `total / n`, kỳ cuối cộng phần dư. Tiền là số nguyên đồng (`long`), không dùng `double`.
2. Viết test invariant: với `total` trong `{7, 999_999, 1_000_001, 12_345_678}` và `n` từ 2 đến 7, tổng các kỳ đúng bằng `total`.
3. Thử cùng phép chia bằng `BigDecimal`: `new BigDecimal("1000000").divide(BigDecimal.valueOf(3))`, rồi `divide(BigDecimal.valueOf(3), 0, RoundingMode.DOWN)`.
4. Giữ hạn mức bằng một câu `UPDATE credit_line SET used = used + :x WHERE account_id = :id AND credit_limit - used >= :x`; 0 dòng thì `422 CREDIT_LIMIT_EXCEEDED`.
5. Bắn 10 đơn 300.000 đ cùng lúc vào hạn mức 1.000.000 đ; in số `201`, số `422` và hạn mức còn lại.

### Kết quả phải thấy
```text
split(1000000, 3) = [333333, 333333, 333334], sum = 1000000
divide(3)          -> ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
divide(3, 0, DOWN) = 333333
10 concurrent purchases of 300000, limit 1000000 -> 201 x 3, 422 x 7, available = 100000
```

### Thử phá
Đổi bước 4 thành đọc rồi ghi: `SELECT credit_limit - used` trong Java, đủ thì `UPDATE credit_line SET used = ?`. Bắn lại 10 đơn vài lần: sẽ có lần số `201` lớn hơn 3 mà `used` nhỏ hơn tổng các đơn đã nhận, vì các lượt ghi đè nhau. Hạn mức bị vượt mà sổ không biết.

### Agent hỏi lại bạn
- Dồn phần dư vào kỳ đầu hay kỳ cuối: khác gì cho khách và cho đối soát?
- Một tài khoản nhận 1.000 đơn mỗi giây: câu `UPDATE` trên một dòng `credit_line` nghẽn ở đâu?
- Đơn đã trả 1 trên 3 kỳ thì bị hoàn: trả lại hạn mức bao nhiêu?
::::

Một hoá đơn có ba dòng, mỗi dòng 333.333đ, thuế VAT 10%. Màn hình giỏ hàng ghi tiền thuế 99.999đ. Báo cáo của kế toán ghi 100.000đ. Cả hai bên đều tính bằng `BigDecimal`, kiểu số thập phân chính xác của Java, và soát lại từng phép tính thì không bên nào sai.

## Làm tròn VAT từng dòng hay cả hoá đơn

10% của 333.333 là 33.333,3. Giỏ hàng làm tròn từng dòng thành 33.333 rồi cộng ba dòng lại. Kế toán cộng cả hoá đơn được 999.999, lấy 10% là 99.999,9 rồi mới làm tròn, thành 100.000. Cách nào cũng dùng được. Một hệ thống có cả hai thì ngày nào đối soát cũng lệch.

Câu hỏi này kế toán mới có quyền trả lời, nên hỏi họ trước. Có câu trả lời rồi thì viết nó vào đúng một hàm, chỗ nào cần VAT cũng gọi hàm đó:

```java
static BigDecimal vat(BigDecimal amount) {
    return amount.multiply(new BigDecimal("0.10"))
                 .setScale(0, RoundingMode.HALF_UP);   // 99999.90 thành 100000
}
```

`setScale(0, …)` nghĩa là giữ 0 chữ số sau dấu phẩy. `HALF_UP` là làm tròn như ở trường, từ nửa trở lên thì lên. Báo cáo cộng rất nhiều số có khi dùng `HALF_EVEN`, gặp đúng một nửa thì về số chẵn, để phần lệch không dồn mãi về một phía.

Chia đều cũng mất tiền theo cách tương tự. 100.000đ chia ba người, mỗi người 33.333đ, cộng lại còn 99.999đ. Đổi cách làm tròn cũng không hết lệch, vì phép chia có dư. Phải chọn một người trả thêm phần dư, và cộng các phần lại phải ra đúng số ban đầu. Bài tập 1 luyện đúng việc này.

## Ba lỗi BigDecimal khi khởi tạo, chia và so sánh

Tiền không để trong `double` vì kiểu này lưu số bằng các bit 0 và 1, mà 0,1 đổi sang hệ nhị phân thì dài vô hạn nên phải cắt bớt. `0.1 + 0.2` ra `0.30000000000000004`. `BigDecimal` tránh chuyện đó bằng cách giữ một số nguyên, kèm một con số cho biết có mấy chữ số sau dấu phẩy, gọi là scale. `19.99` được giữ là 1999 với scale 2.

Khi dùng `BigDecimal`, hãy để ý ba chỗ:

```java
new BigDecimal(0.1);      // 0.1000000000000000055511151231257827021181583404541015625
new BigDecimal("0.1");    // 0.1

BigDecimal three = new BigDecimal("3");
BigDecimal.ONE.divide(three);
// ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
BigDecimal.ONE.divide(three, 4, RoundingMode.HALF_UP);     // 0.3333

new BigDecimal("2.0").equals(new BigDecimal("2.00"));      // false
new BigDecimal("2.0").compareTo(new BigDecimal("2.00"));   // 0, tức là bằng nhau
```

Dòng đầu nhận một `double` nên chép luôn phần lệch của nó. Hãy tạo từ chuỗi trong ngoặc kép.

`divide` mà không nói giữ mấy chữ số thì gặp phép chia không hết là ném exception. Test với 100 chia 4 vẫn xanh, tới hoá đơn chia ba mới hỏng, nên lúc nào cũng ghi rõ số chữ số và cách làm tròn.

`equals` so cả scale, nên coi `2.0` và `2.00` là khác nhau. Dùng chúng làm khoá trong `HashMap` thì thành hai khoá. So tiền bằng `compareTo(...) == 0`.

Chỉ có một loại tiền và chủ yếu cộng trừ thì mình chọn `long` tính theo đơn vị nhỏ nhất, như đồng hay cent. Nó nhanh và tránh được cả ba chỗ trên. Có thuế, lãi suất, tỉ giá thì dùng `BigDecimal`. Cột trong database đi theo kiểu Java: `BIGINT` cho `long`, `NUMERIC(19, 4)` cho `BigDecimal`. Số nguyên vượt cả `long` thì có `BigInteger`, code nghiệp vụ hiếm khi cần tới.

## So sánh Long bằng == sai từ số 128

Danh sách và `Map` của Java chỉ chứa được object, mà `int`, `long` thì không phải object. Vì vậy mỗi kiểu số có một class bọc bên ngoài, gọi là wrapper: `Integer` cho `int`, `Long` cho `long`. Java tự bọc (boxing) và tự mở (unboxing) khi cần, bạn ít khi để ý tới, cho tới lúc gặp hai chuyện này:

```java
Long a = 127L, b = 127L;    // a == b là true
Long c = 128L, d = 128L;    // c == d là false
Objects.equals(c, d);       // true

Map<String, Integer> stock = new HashMap<>();
int q = stock.get("x");     // NullPointerException
```

`==` giữa hai object kiểm tra xem chúng có phải cùng một object trong bộ nhớ không. Java giữ sẵn object cho các số từ -128 tới 127 và dùng chung, nên số nhỏ thì tình cờ đúng. Test thường dùng id 1, 2, 3, còn khách thật có id 10452. Dùng `Objects.equals`, hoặc giữ id là `long` trong code của mình.

Dòng cuối bị lỗi lúc unboxing: không có khoá `x` nên `get` trả về `null`, và Java không lấy được số `int` nào từ `null`.

## So sánh String bằng equals, nối chuỗi bằng StringBuilder

`String` cũng là object. Hai chuỗi giống nhau chưa chắc là cùng một object, nên phải so bằng `equals`. Ngoài ra, `String` tạo xong thì không sửa được (immutable). Nhờ vậy nhiều nơi giữ chung một chuỗi mà không sợ ai đổi.

Đổi lại, mỗi lần nối là một chuỗi mới. Ghép vài mẩu trên một dòng thì dùng `+`. Có sẵn danh sách thì `String.join(",", ids)`. Trong vòng lặp thì dùng `StringBuilder`, bài [mảng và chuỗi](https://steelreed.com/posts/mang-va-chuoi-java/) có đo thử hai cách chênh nhau bao nhiêu.

## Bài tập

### Bài 1: Chia đều hoá đơn bằng BigDecimal

AI viết hàm chia đều một hoá đơn, kèm câu "chính xác tới từng đồng vì dùng `BigDecimal` và `HALF_UP`":

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.HALF_UP);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    return parts;
}
```

Tìm lỗi, nghĩ ra một test làm nó đỏ, rồi sửa.

::::deep[Lời giải Bài 1]
Các phần cộng lại không ra tổng ban đầu. 100.000 chia 3 thành ba phần 33.333, thiếu 1 đồng. 200.000 chia 3 thành ba phần 66.667, tổng 200.001, thu thừa của khách 1 đồng.

Test: cho `total` chạy từ 1 tới 1.000.000 và `n` từ 1 tới 10, lần nào cộng các phần cũng phải bằng `total`.

Sửa: làm tròn xuống (`RoundingMode.DOWN`), tính phần còn thiếu là `total - share × n`, rồi cộng thêm 1 đồng cho từng ấy người đầu tiên. Ai chịu thêm đồng lẻ là chuyện của nghiệp vụ. Hãy hỏi, đừng để AI tự chọn.
::::

### Bài 2: Lỗi 403 với user có id từ 128

Một số khách mở đơn của chính mình thì bị báo 403 (không có quyền). Log có `userId=128 owner=128 allowed=false` và `userId=97 owner=97 allowed=true`. Code kiểm là `if (order.getUserId() == currentUser.getId())`, cả hai hàm trả về `Long`. Vì sao, làm gì trong 15 phút đầu, và sửa thế nào để không gặp lại?

::::deep[Lời giải Bài 2]
`==` kiểm tra hai bên có phải cùng một object không. Id tới 127 lấy từ cache dùng chung nên là cùng một object, từ 128 trở đi là hai object riêng.

15 phút đầu: đổi sang `Objects.equals(a, b)`, đưa lên, rồi xem số dòng `allowed=false` có giảm xuống không.

Để không gặp lại: cho dữ liệu test dùng id lớn hơn 127, và bật luật `RC_REF_COMPARISON` của SpotBugs, công cụ soi lỗi chạy cùng lúc build.
::::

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
