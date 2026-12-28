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

Một trang blog đếm lượt xem bằng biến `int views`. Hai năm không có chuyện gì, tới một sáng bài nổi nhất hiện `-2147483648` lượt xem. Không ai sửa code, log cũng không có lỗi.

Biến là một chỗ trong bộ nhớ được đặt tên, ở đây tên là `views`. Chữ `int` đứng trước là kiểu (type), cho Java biết chỗ đó chứa loại dữ liệu gì và rộng bao nhiêu. Bộ đếm hỏng vì số lượt xem đã vượt mức lớn nhất mà `int` chứa được.

## int chiếm 32 bit nên bị tràn số khi vượt giới hạn

Bit là một ô chỉ ghi được 0 hoặc 1. `int` có 32 ô như vậy, đủ để đếm từ khoảng âm 2,1 tỷ tới dương 2,1 tỷ. Cộng thêm 1 vào số lớn nhất thì Java quay về số nhỏ nhất, như đồng hồ cây số chạy hết 999999 rồi về 000000. Chuyện này gọi là tràn số (overflow).

```java
int views = Integer.MAX_VALUE;         // 2147483647
views++;                               // cộng 1: thành -2147483648
Math.addExact(Integer.MAX_VALUE, 1);   // ArithmeticException: integer overflow
```

`long` có 64 bit, chứa tới khoảng 9,2 tỷ tỷ. Id, lượt xem, tổng cộng dồn qua nhiều năm thì mình để `long` từ đầu, mỗi số chỉ tốn thêm 4 byte. `int` dùng cho thứ chắc chắn nhỏ, như số món trong một đơn hàng. Ở chỗ tràn số là mất tiền hay sai kho thì cộng bằng `Math.addExact`, tràn là chương trình dừng và báo ngay.

## Ép kiểu long sang int làm mất dữ liệu

Chuyển sang `long` rồi vẫn có thể sai nếu biến nhận giá trị là `int`. Viết `int id = 5_000_000_123L;` thì Java không chịu dịch. (Dấu gạch dưới chỉ để dễ đọc, chữ `L` ở cuối cho biết đây là số `long`.)

```text
error: incompatible types: possible lossy conversion from long to int
```

Câu này nói rằng đổi từ `long` sang `int` có thể mất dữ liệu. Nhiều người thêm `(int)` vào cho hết báo đỏ, và lúc đó dữ liệu mới mất thật:

```java
long id = 5_000_000_123L;
int wrong = (int) id;            // 705032827, id của người khác
int safe = Math.toIntExact(id);  // ArithmeticException: integer overflow
```

`(int)` gọi là ép kiểu (cast). Viết như vậy là bạn chấp nhận mất dữ liệu, nên Java cắt phần không vừa và trả về một con số khác hẳn. Thường thì cách sửa đúng là đổi kiểu của biến nhận sang `long`. Ép số lẻ về số nguyên cũng mất phần lẻ, `(int) 3.99` là 3.

## double có sai số nên tiền phải dùng BigDecimal hoặc long

Số có phần lẻ thì dùng `double`. Cộng 0,1 mười lần, bạn chờ số 1:

```java
double sum = 0;
for (int i = 0; i < 10; i++) sum += 0.1;   // 0.9999999999999999

BigDecimal a = new BigDecimal("0.1");
BigDecimal b = new BigDecimal("0.2");
a.add(b);                                  // 0.3
```

`double` cũng chỉ có các ô 0 và 1. Số 0,1 viết theo kiểu đó thì dài vô tận, giống 1/3 viết ra là 0,333…, nên máy phải cắt bớt. Phần lệch rất nhỏ, đo nhiệt độ hay tính điểm trung bình thì không sao. Tiền phải khớp tới đồng cuối cùng, nên đừng để tiền trong `double`.

Chỉ có tiền Việt và chủ yếu là cộng trừ thì `long` tính theo đồng là gọn nhất. Có thuế, lãi suất, tỉ giá thì dùng `BigDecimal`, kiểu số thập phân chính xác của Java, và tạo nó từ số nằm trong ngoặc kép như trên. [Bài về BigDecimal](https://steelreed.com/posts/wrapper-bigdecimal-va-string/) đi kỹ hơn phần này.

## Số điện thoại và mã có số 0 ở đầu dùng String

Số điện thoại, mã bưu chính, mã chi nhánh trông giống số, nhưng không ai đem cộng chúng với nhau. Lưu bằng kiểu số thì mất số 0 ở đầu. Hãy để `String`, kiểu dành cho chuỗi ký tự. Trong code Java, số 0 đứng đầu còn làm đổi giá trị: `int code = 010;` ra 8, vì Java hiểu đó là số viết theo hệ đếm 8.

## Kiểu nguyên thuỷ, kiểu tham chiếu và lỗi null khi unboxing

`int`, `long`, `double`, `boolean` (đúng hoặc sai), `char` (một ký tự) cùng ba kiểu ít gặp `byte`, `short`, `float` gọi chung là kiểu nguyên thuỷ (primitive type). Biến chứa thẳng giá trị. `String` viết hoa chữ đầu và thuộc loại khác. Biến loại này chứa địa chỉ dẫn tới dữ liệu, gọi là tham chiếu (reference), và nó có thể chưa dẫn tới đâu cả. Khi đó nó là `null`.

`int` có một bản viết hoa là `Integer`, dùng khi cần cất số vào danh sách, vào bảng tra. Java tự đổi qua lại giữa hai bản (đổi `Integer` về `int` gọi là unboxing), và lỗi xảy ra khi `Integer` đang là `null`:

```java
Map<String, Integer> stock = new HashMap<>();   // bảng tra: tên hàng, số lượng
int a = stock.get("bút");                       // NullPointerException
int b = stock.getOrDefault("bút", 0);           // 0
```

Trong bảng chưa có "bút" nên `get` trả về `null`. Java không đổi được `null` thành số `int` nên ném `NullPointerException` và chương trình dừng. Trước khi viết `getOrDefault`, hãy xác định món không có trong bảng nghĩa là số lượng bằng 0 hay là chưa biết số lượng.

Lúc đọc lại code, kể cả code AI viết giúp, mình tìm ba thứ trước: `double` đi cùng tiền, chữ `(int)`, và kết quả của `get` gán thẳng vào `int`.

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
