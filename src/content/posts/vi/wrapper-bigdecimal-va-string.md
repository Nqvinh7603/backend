---
title: "Lập trình hướng đối tượng: wrapper class, BigInteger/BigDecimal và String"
description: "Vì sao tiền lệch 1 đồng mà không báo lỗi, vì sao so hai id bằng == chỉ đúng tới 127; cách chọn giữa double, long, BigDecimal, wrapper và String/StringBuilder; cách duyệt code tính tiền do AI viết."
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
```mermaid
flowchart LR
  D["double: 0.1 + 0.2"] --> D2["BigDecimal hoặc long đơn vị nhỏ nhất"]
  R["Làm tròn mỗi dòng"] --> R2["một quy tắc, một chỗ"]
  W["Long == Long"] --> W2["equals"]
  S["+= trong vòng lặp"] --> S2["StringBuilder"]
```

- `double` là số nhị phân: `0.1 + 0.2` ra `0.30000000000000004`; tiền dùng **`BigDecimal`** hoặc **`long` theo đơn vị nhỏ nhất**.
- `BigDecimal` tạo từ `String`, chia kèm scale + `RoundingMode`, so bằng **`compareTo`** vì `equals` so cả scale.
- Làm tròn ở dòng hay ở tổng cho hai kết quả khác nhau; chốt **một quy tắc và một chỗ**.
- Wrapper cache -128..127 nên `==` chỉ tình cờ đúng; unbox `null` ném `NullPointerException`.
- `String` immutable; nối trong vòng lặp là O(n²), dùng `StringBuilder` hoặc `String.join`.

**Đọc tiếp nếu:** service của bạn tính tiền, chia hoá đơn hay so id kiểu `Long`.
:::

::::sheet
### Wrapper và autoboxing
Primitive không phải object, nên mỗi primitive có một **wrapper** immutable, `final` để dùng trong generics và nhận `null`. **Autoboxing**: compiler tự đổi `int ↔ Integer`.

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
**String** immutable: an toàn cho string pool, thread-safe, cache được hash. Nối trong vòng lặp tạo chuỗi mới mỗi vòng, **O(n²)**.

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

## 1. Vấn đề

Hoá đơn ba dòng, mỗi dòng 333.333đ, VAT 10%. Màn hình giỏ hàng làm tròn VAT từng dòng rồi cộng: **99.999đ**. Báo cáo kế toán tính VAT trên tổng: **100.000đ**. Đối soát báo lệch hằng ngày, không có exception nào.

## 2. Ý chính

Máy lưu số theo biểu diễn hữu hạn; mỗi lần đổi biểu diễn hoặc làm tròn là một chỗ có thể mất tiền âm thầm. Không riêng Java: `Number` của JavaScript, `float64` của Go, `float` của Python đều là IEEE 754 nhị phân.

| Nguồn sai | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Số nhị phân | `0.1 + 0.2 != 0.3` | 0,1 không biểu diễn chính xác bằng bit |
| Làm tròn | lệch 1 đồng giữa hai màn hình | làm tròn ở hai chỗ, hai quy tắc |
| Chia đều | chia 100.000đ cho 3 người ra 99.999đ | phần dư bị bỏ |
| So sánh | `2.0` và `2.00` là hai key; `Long` 128 khác 128 | so cả scale; so địa chỉ object |

### 2.1 Chọn kiểu nào?

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `long` theo đơn vị nhỏ nhất | một loại tiền, chỉ cộng trừ, cần nhanh | tỉ giá, lãi suất nhiều chữ số thập phân |
| `BigDecimal` | tiền có nhân chia, tỉ giá, thuế | tính toán khoa học cần tốc độ |
| `double` | đo đạc, thống kê, điểm ML | tiền, số lượng phải khớp tuyệt đối |
| `BigInteger` | số nguyên vượt `long` (~9,2 × 10¹⁸) | id thường, counter |
| Wrapper (`Integer`, `Long`) | generics, giá trị có thể vắng | vòng lặp nóng; so sánh bằng `==` |

### 2.2 Ba quy tắc giữ tiền đúng

- Chỉ làm tròn ở **một chỗ** đã thống nhất với kế toán (dòng hay tổng), trong một hàm duy nhất.
- Chia đều thì phần dư phải đi đâu đó: tổng các phần luôn bằng tổng ban đầu.
- Cột database khớp kiểu Java: `NUMERIC(19, 4)` cho `BigDecimal`, `BIGINT` cho `long`.

## 3. Trong Java

```java
BigDecimal price = new BigDecimal("19.99");          // từ String, không từ double
new BigDecimal(0.1);                                 // 0.1000000000000000055511151231257827...
BigDecimal vat = price.multiply(new BigDecimal("0.10"))
        .setScale(0, RoundingMode.HALF_UP);          // làm tròn ở đúng một chỗ
BigDecimal share = total.divide(BigDecimal.valueOf(3),
        0, RoundingMode.DOWN);                       // divide luôn kèm scale + RoundingMode
new BigDecimal("2.0").equals(new BigDecimal("2.00"));     // false: khác scale
new BigDecimal("2.0").compareTo(new BigDecimal("2.00"));  // 0

Long a = 128L, b = 128L;
a == b;                                              // false; Objects.equals(a, b) -> true

String csv = String.join(",", ids);                  // thay cho += trong vòng lặp
```

`HALF_EVEN` (làm tròn kiểu ngân hàng) giảm sai lệch tích luỹ khi tổng hợp nhiều số; chọn cùng kế toán. Ngôn ngữ khác: C# `decimal`; Python `decimal.Decimal`; Go dùng `int64` đơn vị nhỏ nhất hoặc `shopspring/decimal`.

::::deep[Wrapper và String bên trong]
- **Autoboxing**: `Integer c = a + b` là unbox, cộng, rồi `Integer.valueOf(...)`. `Integer.valueOf` bảo đảm cache -128..127; ngoài khoảng đó là object mới.
- **Unbox `null`**: `int x = map.get("k")` khi không có key ném `NullPointerException`. Hay gặp ở map, cột JPA nullable, JSON thiếu field.
- **`String` immutable** vì string pool (literal giống nhau dùng chung object), bảo mật và hash được cache. `"hi" == "hi"` là `true` (cùng pool), `new String("hi") == "hi"` là `false`.
- **Compact strings** (Java 9): chuỗi Latin-1 lưu 1 byte mỗi ký tự. `+` trong một biểu thức đơn lẻ được compiler tối ưu, chỉ vòng lặp mới cần `StringBuilder`.
::::

## 4. Làm việc với AI

**Giao cho AI:** test giá trị biên (chia 100.000 cho 3, 7, 0; số âm; `null`), property test "tổng các phần bằng tổng ban đầu", chuyển code `double` sang `BigDecimal`.

**Tự kiểm trong code AI viết:**

- [ ] Không có `new BigDecimal(double)`.
- [ ] Mọi `divide` có scale và `RoundingMode`.
- [ ] Làm tròn nằm ở đúng một hàm; `setScale` không rải khắp service.
- [ ] Chia đều có xử lý phần dư; có test `sum(parts) == total`.
- [ ] Không có `==` giữa hai `Integer`/`Long`.

## 5. Bài tập

### Bài 1: Hàm chia hoá đơn

AI mô tả "chính xác tới từng đồng vì dùng `BigDecimal` và `HALF_UP`":

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.HALF_UP);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    return parts;
}
```

Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
Mỗi phần làm tròn độc lập nên tổng các phần khác tổng ban đầu: 100.000 chia 3 ra `[33333, 33333, 33333]` = 99.999 (mất 1 đồng); 200.000 chia 3 ra `[66667, 66667, 66667]` = 200.001 (thu thừa).

Test: với `total` từ 1 tới 1.000.000 và `n` từ 1 tới 10, `sum(split(total, n)).compareTo(total) == 0`.

Sửa: làm tròn **xuống**, rồi cộng 1 đồng cho `remainder` phần đầu tiên (`remainder = total - share × n`). Ai nhận đồng dư là quyết định nghiệp vụ: hỏi lại, không để AI tự chọn.
::::

### Bài 2: 403 với user id từ 128

Một số người dùng mở đơn của chính mình nhận `403`. Log: `userId=128 owner=128 allowed=false`, `userId=97 owner=97 allowed=true`. Code: `if (order.getUserId() == currentUser.getId())`, cả hai trả `Long`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán**: `==` so địa chỉ object. `Long.valueOf` cache -128..127, nên id ≤ 127 tình cờ cùng object; từ 128 là hai object khác nhau.
- **15 phút**: hotfix `Objects.equals(a, b)`, deploy, kiểm log `allowed=false` về 0.
- **Sửa gốc**: bật rule static analysis (SpotBugs `RC_REF_COMPARISON`) trong CI; dữ liệu test dùng id lớn hơn 127.
::::

## Tóm tắt

- Tiền dùng `BigDecimal` hoặc `long` đơn vị nhỏ nhất, không `double`.
- `BigDecimal` từ `String`, `divide` kèm scale và `RoundingMode`, so bằng `compareTo`.
- Làm tròn ở một chỗ; chia đều không mất đồng nào.
- Wrapper so bằng `equals`; coi chừng unbox `null`.
- Nối chuỗi trong vòng lặp dùng `StringBuilder`.

Đọc thêm: [Đặt vé máy bay: booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su).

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
