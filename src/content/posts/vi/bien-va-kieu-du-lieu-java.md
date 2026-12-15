---
title: "Java cơ bản: biến, kiểu dữ liệu và ép kiểu"
description: "Vì sao số trong máy tính sai mà không báo lỗi: tràn số, làm tròn, ép kiểu mất dữ liệu, null khi unboxing; cách chọn kiểu cho tiền, id, counter và mã; 8 primitive type, primitive và reference, wrapper; cách duyệt code AI viết có đụng tới số."
date: 2026-11-17
area: java-core
level: junior
access: free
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
- `int` chỉ tới ±2,1 tỷ: counter, tổng tiền, id lớn dùng `long`; cần báo lỗi khi tràn thì `Math.addExact`.
- `double` là số nhị phân gần đúng: `0.1 + 0.2` ra `0.30000000000000004`; tiền dùng `BigDecimal` hoặc `long`.
- Biến primitive chứa luôn giá trị; biến reference chứa địa chỉ object, và có thể là `null`.
- Unboxing một `Integer` `null` ném `NullPointerException`; mã có số 0 ở đầu lưu bằng `String`.

**Đọc tiếp nếu:** bạn sắp lưu tiền, id hay counter, hoặc duyệt code AI viết có `double`, `(int)` hay `Integer`.
:::

::::sheet
### Tám primitive type
**Biến** là tên gắn với một vùng nhớ; **kiểu** quyết định vùng nhớ lớn bao nhiêu. Java có 8 primitive type; `String` là class, không phải primitive.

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

## 1. Vấn đề

Counter lượt xem kiểu `int` chạy tốt hai năm, rồi một sáng dashboard hiện `-2147483648`. Cùng tuần, cộng mười lần 0,1 bằng `double` ra `0.9999999999999999`, và id `long` 5.000.000.123 ép về `int` thành 705.032.827, id của người khác. Không dòng nào ném exception.

## 2. Ý chính

Số nằm trong **hộp có số bit cố định**. Giá trị không vừa thì bị biến đổi, và phần lớn ngôn ngữ làm việc đó âm thầm.

| Hiện tượng | Ví dụ Java | Cũng gặp ở |
| --- | --- | --- |
| **Tràn số** (overflow) | `Integer.MAX_VALUE + 1` ra `-2147483648` | Go, C#; PostgreSQL thì báo lỗi |
| **Sai số dấu phẩy động** | `0.1 + 0.2` ra `0.30000000000000004` | JavaScript, Python |
| **Ép kiểu thu hẹp** (narrowing) | `(int) 5_000_000_123L` ra `705032827` | Go `int32(x)`, C |
| **Null thay cho số** | `int q = map.get("x")` ném NPE | cột nullable trong SQL |

### 2.1 Chọn kiểu nào?

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `int` | chỉ số mảng, số lượng trong một đơn | counter sống lâu, tổng tiền, id bảng lớn |
| `long` | id, timestamp mili giây, counter, tiền theo đơn vị nhỏ nhất | cần phần lẻ không cố định (lãi suất) |
| `double` | đo lường, thống kê, toạ độ | tiền, số lượng phải khớp tuyệt đối |
| `BigDecimal` | tiền có phần lẻ, lãi suất, tỉ giá | vòng lặp nóng mà `long` đủ dùng |
| `Integer`, `Long` | collection, generics, cột nullable | biến cục bộ, counter trong vòng lặp |
| `String` | mã bưu chính, mã chi nhánh, số điện thoại | giá trị đem cộng trừ |

Kiểm kiểu ở cả hai đầu ranh giới: cột `BIGINT` mà field Java là `int` thì tràn lúc đọc lên. Số trong JavaScript là `double`, nên id lớn hơn 2⁵³ − 1 gửi qua JSON bị làm tròn ở frontend.

## 3. Trong Java

```java
int views = Integer.MAX_VALUE;
views++;                                   // -2147483648, không exception
Math.addExact(Integer.MAX_VALUE, 1);       // ném ArithmeticException

long id = 5_000_000_123L;
int wrong = (int) id;                      // 705032827: chỉ giữ 32 bit thấp
int safe = Math.toIntExact(id);            // ném ArithmeticException

double sum = 0;
for (int i = 0; i < 10; i++) sum += 0.1;   // 0.9999999999999999
BigDecimal money = new BigDecimal("0.1").add(new BigDecimal("0.2")); // 0.3

Map<String, Integer> stock = new HashMap<>();
int q = stock.getOrDefault("x", 0);        // stock.get("x") sẽ ném NPE khi unboxing
int code = 010;                            // 8: số 0 ở đầu là hệ bát phân
```

Ngôn ngữ khác: Go quấn vòng như Java, dùng `math/big` cho số lớn; C# có khối `checked { }`; Node.js có `BigInt`.

::::deep[8 primitive type, primitive và reference]
| Kiểu | Bit | Phạm vi | Mặc định (field) |
| --- | --- | --- | --- |
| `byte` | 8 | −128 … 127 | `0` |
| `short` | 16 | −32.768 … 32.767 | `0` |
| `int` | 32 | khoảng ±2,1 tỷ | `0` |
| `long` | 64 | khoảng ±9,2 × 10¹⁸ | `0L` |
| `float` | 32 | ~7 chữ số có nghĩa | `0.0f` |
| `double` | 64 | ~15–16 chữ số có nghĩa | `0.0` |
| `char` | 16 | `'\u0000'` … `'\uffff'` | `'\u0000'` |
| `boolean` | | `true`, `false` | `false` |

- **Primitive** chứa luôn giá trị, không bao giờ `null`. **Reference** (`String`, `Integer`, mảng, object) chứa địa chỉ, có thể `null`.
- **Wrapper** (`Integer`, `Long`) bọc primitive để dùng trong collection. Java tự **boxing**/**unboxing**; unboxing `null` ném NPE.
- Biến cục bộ phải gán trước khi dùng; chỉ field mới có giá trị mặc định.
- **Widening** (`int` → `long`) tự động, an toàn. **Narrowing** (`long` → `int`, `double` → `int`) phải viết `(int)`, cắt phần lẻ và bit cao.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh giá trị biên để test (`0`, `-1`, `Integer.MAX_VALUE`, 2⁵³, chuỗi `"08"`), chuyển `double` sang `BigDecimal` trong một module.

**Tự kiểm trong code AI viết:**

- [ ] Không có `double`/`float` cho tiền; tìm `double price`, `double amount` trên cả repo.
- [ ] `BigDecimal` tạo từ chuỗi hoặc `BigDecimal.valueOf`, không `new BigDecimal(0.1)`; so bằng `compareTo`.
- [ ] Mỗi chỗ `(int)` ép từ `long` có lý do; nếu không thì `Math.toIntExact`.
- [ ] Kiểu field Java khớp kiểu cột (`BIGINT` ↔ `long`, `NUMERIC` ↔ `BigDecimal`).
- [ ] Không unboxing một `Integer` có thể `null` (`map.get`, cột nullable, field JSON thiếu).

## 5. Bài tập

### Bài 1: Duyệt hàm tính tiền

AI mô tả PR: "Đã đổi sang BigDecimal nên tiền chính xác tuyệt đối". Test với giỏ `[0.1, 0.2]`, `paid = "0.30"` đỏ. Tìm hai lỗi.

```java
static boolean isPaidInFull(double[] prices, BigDecimal paid) {
    BigDecimal total = BigDecimal.ZERO;
    for (double p : prices) total = total.add(new BigDecimal(p));
    return total.equals(paid);
}
```

::::deep[Lời giải Bài 1]
1. `new BigDecimal(double)` chép nguyên sai số nhị phân: `new BigDecimal(0.1)` là `0.1000000000000000055511151231257827021181583404541015625`. Giá phải vào hệ thống dạng chuỗi hoặc `BigDecimal` từ đầu; buộc nhận `double` thì dùng `BigDecimal.valueOf(p)`.
2. `BigDecimal.equals` so cả **scale**: `2.0` khác `2.00`. So số tiền bằng `compareTo(...) == 0`.

```java
static boolean isPaidInFull(List<BigDecimal> prices, BigDecimal paid) {
    BigDecimal total = prices.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    return total.compareTo(paid) == 0;
}
```
::::

### Bài 2: Đọc sự cố

Dashboard lúc 09:12: `total_views` của bài hot nhảy từ `2147483100` sang `-2147483196`. Cột database là `BIGINT`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** vượt `Integer.MAX_VALUE` rồi quấn về số âm. Database là `BIGINT` nên lỗi ở Java: field `int views` hoặc phép cộng làm trên `int`.
- **15 phút:** ẩn số âm trên dashboard, ngừng ghi đè giá trị âm xuống database.
- **Sửa gốc:** đổi field và DTO sang `long`, dùng `Math.addExact` để tràn thì ném lỗi; tăng ngay trong database (`UPDATE post SET views = views + 1 WHERE id = ?`) thay vì đọc, cộng, ghi lại. Thêm test `Integer.MAX_VALUE - 1` cộng 2.
::::

## Tóm tắt

- Ba cách số sai âm thầm: tràn số, sai số dấu phẩy động, ép kiểu thu hẹp.
- Counter, id, tổng: `long`; tiền: `BigDecimal` hoặc `long` đơn vị nhỏ nhất; mã: `String`.
- `Math.addExact`, `Math.toIntExact` biến tràn âm thầm thành exception.
- Primitive chứa giá trị; reference có thể `null`, và unboxing `null` ném NPE.
- Kiểm kiểu ở ranh giới: Java ↔ cột database ↔ JSON cho JavaScript.

Đọc thêm: [Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java).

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
