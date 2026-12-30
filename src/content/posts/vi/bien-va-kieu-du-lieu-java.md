---
title: "Java cơ bản: biến, kiểu dữ liệu và ép kiểu"
description: "Bộ đếm lượt xem chạy tốt hai năm rồi một sáng hiện số âm. Từ con số đó hiểu biến là gì, vì sao phải chọn kiểu, và nên dùng kiểu nào cho id, tiền, số lượng hay số điện thoại."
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
Mỗi kiểu số trong Java có cỡ cố định, giá trị không vừa thì bị đổi thành số khác mà thường không báo lỗi. Id, bộ đếm và tổng cộng dồn nên để `long`. Tiền để `BigDecimal`, hoặc `long` tính theo đồng. Số điện thoại hay mã có số 0 ở đầu thì để `String`.
:::

::::sheet
### Tám kiểu primitive của Java
Biến là một vùng nhớ được đặt tên, còn kiểu quy định vùng nhớ đó chứa gì và rộng bao nhiêu. Java có 8 **primitive type**, còn `String` là class.

| Kiểu | Kích thước | Ghi nhớ |
| --- | --- | --- |
| `int` | 32 bit | khoảng ±2,1 tỷ |
| `long` | 64 bit | khoảng ±9,2 × 10¹⁸, hậu tố `L` |
| `double` | 64 bit | 15–16 chữ số có nghĩa |
| `char` | 16 bit | một đơn vị UTF-16 |

### Biến primitive và biến reference
Biến primitive cục bộ chứa thẳng giá trị trên stack. Biến **reference** chỉ chứa địa chỉ của object trên heap.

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

### Wrapper class và autoboxing
Mỗi primitive có một wrapper class, như `Integer` của `int`, để dùng với collection và biểu diễn `null`. Compiler tự đổi qua lại, gọi là **autoboxing**.

```java
Integer boxed = 42;   // Integer.valueOf(42)
int unboxed = boxed;  // boxed.intValue()
Map<String, Integer> stock = new HashMap<>();
int q = stock.get("x");          // NPE
int ok = stock.getOrDefault("x", 0);
```

### Ép kiểu widening và narrowing
Đổi kiểu nhỏ sang kiểu lớn (widening) thì Java tự làm. Đổi kiểu lớn sang kiểu nhỏ (**narrowing**) phải viết `(kiểu)` và có thể mất dữ liệu mà không có cảnh báo.

| Biểu thức | Kết quả |
| --- | --- |
| `(int) 3.99` | 3, cắt phần lẻ |
| `(byte) 200` | -56, do tràn số |
| `float f = 123_456_789_123L` | chỉ còn gần đúng |
| `Math.toIntExact(5_000_000_000L)` | ném `ArithmeticException` |

### Kiểu char là số nguyên 16 bit
`char` là số nguyên không dấu 16 bit nên cộng trừ được như số. 128 mã đầu trùng với ASCII.

- `'7' - '0'` ra 7; `'a' - 'A'` ra 32
- `'A' + 'B'` in 131, không phải `AB`
- `c += 1` được; `c = c + 1` lỗi biên dịch
- `010` là 8 vì số 0 ở đầu báo hệ bát phân

### Ghi nhớ
- Biến cục bộ không có giá trị mặc định; field và mảng thì có.
- Java không quy định `boolean` chiếm bao nhiêu bộ nhớ.
- Biến `var` vẫn có kiểu cố định, do compiler suy ra.
- Tiền dùng `BigDecimal`, hoặc `long` theo đơn vị nhỏ nhất.
### Điểm phỏng vấn
- Vì sao `0.1 + 0.2 != 0.3`? → `double` là số nhị phân nên không lưu chính xác được 0,1.
- Tràn số có ném exception không? → Không, muốn có lỗi thì dùng `Math.addExact`.
- Vì sao không có `List<int>`? → Generic bị xoá kiểu về `Object` nên phải dùng `Integer`, tốn bộ nhớ gấp 4–5 lần.
### Lỗi thường gặp
- Unboxing wrapper `null`, ví dụ `int q = map.get("x")`, gây `NullPointerException`.
- Ép `long` xuống `int` bằng `(int)` làm mất dữ liệu mà không báo lỗi.
- Lưu mã bưu chính, mã chi nhánh bằng kiểu số làm mất số 0 ở đầu.
::::

Một trang blog đếm lượt xem bằng biến `int views`. Hai năm không có chuyện gì, tới một sáng bài nổi nhất hiện `-2147483648` lượt xem, dù không ai sửa code. Biến là một chỗ trong bộ nhớ được đặt tên. Kiểu (type), ở đây là `int`, cho biết chỗ đó chứa gì và rộng bao nhiêu.

## int chiếm 32 bit nên bị tràn số khi vượt giới hạn

**Cộng 1 vào số `int` lớn nhất thì Java quay về số nhỏ nhất mà không báo lỗi. Chuyện này gọi là tràn số (overflow).**

```java
int views = Integer.MAX_VALUE;         // 2147483647
views++;                               // cộng 1: thành -2147483648
Math.addExact(Integer.MAX_VALUE, 1);   // ArithmeticException: integer overflow
```

| Kiểu | Số bit (ô ghi 0 hoặc 1) | Chứa được | Dùng cho |
| --- | --- | --- | --- |
| `int` | 32 | Khoảng ±2,1 tỷ | Thứ chắc chắn nhỏ, như số món trong một đơn |
| `long` | 64 | Khoảng 9,2 tỷ tỷ | Id, lượt xem, tổng cộng dồn nhiều năm |

Mỗi số `long` chỉ tốn thêm 4 byte. Chỗ nào tràn số là mất tiền hay sai kho thì cộng bằng `Math.addExact`, tràn là chương trình dừng và báo ngay.

## Ép kiểu long sang int làm mất dữ liệu

**Thêm `(int)` để hết báo đỏ là chấp nhận mất dữ liệu. Thường nên đổi biến nhận sang `long`.**

Java không chịu dịch `int id = 5_000_000_123L;` vì đổi như vậy có thể mất dữ liệu. (Dấu gạch dưới để dễ đọc, chữ `L` báo số `long`.)

```text
error: incompatible types: possible lossy conversion from long to int
```

Thêm `(int)`, gọi là ép kiểu (cast), thì dịch được nhưng ra số khác hẳn:

```java
long id = 5_000_000_123L;
int wrong = (int) id;            // 705032827, id của người khác
int safe = Math.toIntExact(id);  // ArithmeticException: integer overflow
```

Ép số lẻ về số nguyên cũng mất phần lẻ, `(int) 3.99` là 3.

## double có sai số nên tiền phải dùng BigDecimal hoặc long

**Cộng 0,1 mười lần bằng `double` không ra đúng 1, nên đừng để tiền trong `double`.**

```java
double sum = 0;
for (int i = 0; i < 10; i++) sum += 0.1;   // 0.9999999999999999

BigDecimal a = new BigDecimal("0.1");
BigDecimal b = new BigDecimal("0.2");
a.add(b);                                  // 0.3
```

| Dữ liệu | Kiểu nên dùng |
| --- | --- |
| Nhiệt độ, điểm trung bình | `double`, phần lệch rất nhỏ |
| Tiền Việt, chủ yếu cộng trừ | `long` tính theo đồng |
| Có thuế, lãi suất, tỉ giá | `BigDecimal`, tạo từ số trong ngoặc kép |

Viết bằng các ô 0 và 1 thì số 0,1 dài vô tận, giống 1/3 là 0,333…, nên máy phải cắt bớt. Xem thêm [bài về BigDecimal](https://steelreed.com/posts/wrapper-bigdecimal-va-string/).

## Số điện thoại và mã có số 0 ở đầu dùng String

**Số điện thoại, mã bưu chính, mã chi nhánh thì để `String`, vì kiểu số làm mất số 0 ở đầu.**

Không ai đem cộng các mã này với nhau. Trong code Java, số 0 đứng đầu còn làm đổi giá trị: `int code = 010;` ra 8, vì Java hiểu là số hệ 8.

## Kiểu nguyên thuỷ, kiểu tham chiếu và lỗi null khi unboxing

**`Integer` có thể là `null` còn `int` thì không, nên gán thẳng kết quả của `get` vào `int` có thể gây lỗi.**

```java
Map<String, Integer> stock = new HashMap<>();   // bảng tra: tên hàng, số lượng
int a = stock.get("bút");                       // NullPointerException
int b = stock.getOrDefault("bút", 0);           // 0
```

| Loại | Gồm | Biến chứa gì |
| --- | --- | --- |
| Nguyên thuỷ (primitive) | `int`, `long`, `double`, `boolean`, `char`, `byte`, `short`, `float` | Thẳng giá trị |
| Tham chiếu (reference) | `String`, `Integer` | Địa chỉ tới dữ liệu, chưa có thì là `null` |

`Integer` dùng để cất số vào danh sách, bảng tra. Java tự đổi nó về `int` (unboxing). Bảng chưa có "bút" thì `get` trả `null`, đổi không được nên ném `NullPointerException`.

Trước khi viết `getOrDefault`, hãy xác định món không có trong bảng là số lượng bằng 0 hay chưa biết.

Khi đọc lại code, kể cả code AI viết, tìm ba thứ trước: `double` đi cùng tiền, chữ `(int)`, và `get` gán thẳng vào `int`.

## Bài tập

### Bài 1: So sánh tổng tiền bằng BigDecimal

Hàm này nhận danh sách giá và số tiền khách đã trả, rồi cho biết đã đủ chưa. AI viết nó kèm câu "đã đổi sang BigDecimal nên tiền chính xác tuyệt đối". Thử với giá `[0.1, 0.2]` và khách trả `0.30` thì nó bảo chưa đủ. Có hai lỗi, bạn tìm thử.

```java
static boolean isPaidInFull(double[] prices, BigDecimal paid) {
    BigDecimal total = BigDecimal.ZERO;
    for (double p : prices) total = total.add(new BigDecimal(p));
    return total.equals(paid);
}
```

::::deep[Lời giải Bài 1]
Lỗi thứ nhất: giá vào bằng `double` nên đã lệch từ trước, và `new BigDecimal(p)` chép nguyên phần lệch đó. `new BigDecimal(0.1)` là `0.1000000000000000055511151231257827021181583404541015625`. Giá phải là `BigDecimal` tạo từ chuỗi ngay từ đầu. Buộc phải nhận `double` thì dùng `BigDecimal.valueOf(p)`.

Lỗi thứ hai: `equals` của `BigDecimal` so cả số chữ số sau dấu phẩy, nên `0.3` khác `0.30`. So số tiền thì dùng `compareTo`, bằng nhau thì nó trả về 0.

```java
static boolean isPaidInFull(List<BigDecimal> prices, BigDecimal paid) {
    BigDecimal total = BigDecimal.ZERO;
    for (BigDecimal p : prices) total = total.add(p);
    return total.compareTo(paid) == 0;
}
```
::::

### Bài 2: Sửa bộ đếm lượt xem bị tràn số

Lúc 09:12, lượt xem của một bài đang hot nhảy từ `2147483100` sang `-2147483196`. Cột trong database là `BIGINT`, kiểu 64 bit. Lỗi nằm ở đâu, bạn làm gì trong 15 phút đầu, và sửa hẳn thế nào?

::::deep[Lời giải Bài 2]
Số vượt mức lớn nhất của `int` rồi quay vòng. Cột database rộng 64 bit nên không phải nó, vậy trong code Java có một biến `int views`, hoặc phép cộng đang làm trên `int`.

15 phút đầu: ngừng ghi giá trị âm xuống database để khỏi hỏng thêm, và tạm ẩn số âm trên màn hình.

Sửa hẳn: đổi mọi chỗ giữ lượt xem sang `long`. Tốt hơn nữa là để database tự cộng bằng `UPDATE post SET views = views + 1 WHERE id = ?`, khỏi đọc lên, cộng, rồi ghi lại. Thêm một test bắt đầu từ `Integer.MAX_VALUE - 1` rồi cộng 2.
::::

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
