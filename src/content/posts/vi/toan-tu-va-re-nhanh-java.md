---
title: "Java cơ bản: toán tử, rẽ nhánh và vì sao máy không tính như trên giấy"
description: "Vì sao phép tính trong máy tràn số, chia mất phần lẻ và `==` so nhầm định danh; cách chọn if, switch hay đa hình; cách duyệt số học và rẽ nhánh trong code AI viết. Kèm bit, bù hai, switch expression và pattern matching."
date: 2026-11-17
area: java-core
level: junior
access: free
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

- Số nguyên trong máy có độ rộng cố định: `Integer.MAX_VALUE + 1` quay về `MIN_VALUE`, **không báo lỗi**.
- Chia nguyên cắt về phía 0, `%` mang dấu số bị chia (`-7 % 2 == -1`); cần không âm thì `Math.floorMod`.
- `==` trên object hỏi "cùng một object?": `Integer` 128 `==` 128 là `false`; so giá trị bằng `equals`.
- `&&`, `||` ngắn mạch; `a++` trả giá trị cũ, `x = x++` giữ nguyên `x`, `count++` không atomic.
- `if` cho điều kiện bất kỳ, **switch expression** cho tập giá trị đóng; nhánh theo "loại" dài mãi thì dùng đa hình.

**Đọc tiếp nếu:** bạn từng thấy số âm ở chỗ không thể âm, hoặc sắp duyệt code có `%`, `==` hay `switch`.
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

## 1. Vấn đề

Session "ghi nhớ 30 ngày" tính hạn bằng `30 * 24 * 60 * 60 * 1000`. Kết quả là **-1.702.967.296 ms**: mọi session hết hạn ngay lúc tạo. Test chỉ thử 1 ngày (86.400.000 ms, vừa trong `int`) nên vẫn xanh.

## 2. Ý chính

Toán tử chạy trên kiểu có độ rộng cố định và trên tham chiếu. Kết quả lệch toán học ở ba chỗ.

| Chỗ lệch | Trong Java | Ở nơi khác |
| --- | --- | --- |
| **Tràn số** (overflow) | `int` lưu theo bù hai; tràn quay vòng, không ném lỗi | Go, C# cũng quay vòng; Python không giới hạn |
| **Chia nguyên, số dư** | `-7 / 2 == -3`, `-7 % 2 == -1` | Python làm tròn xuống: `-7 % 2 == 1` |
| **Định danh và giá trị** | `==` trên object so địa chỉ; `Integer` chỉ cache -128..127 | JavaScript `{} === {}` là `false`; SQL `NULL = NULL` không ra `true` |

Thêm: mọi so sánh với `NaN` đều `false`, nên `score < 0 || score > 10` để lọt `NaN`. Viết dạng khẳng định rồi phủ định cả cụm: `!(score >= 0 && score <= 10)`.

### 2.1 Rẽ nhánh bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `if / else if`, guard clause | khoảng giá trị, điều kiện ghép | so một biến với nhiều hằng |
| Switch expression (Java 14+) | tập giá trị đóng, muốn compiler kiểm đủ | điều kiện khoảng như `score >= 8` |
| Pattern switch (Java 21) | rẽ theo kiểu, kèm `when` | tập kiểu mở do module khác thêm |
| Đa hình, `Map<Key, Handler>` | nhánh theo "loại" dài mãi | 2–3 nhánh đơn giản, ít đổi |

Switch expression trên enum không có `default`: thêm hằng mới mà quên xử lý là lỗi biên dịch đúng chỗ.

## 3. Trong Java

```java
long ttlMs = 30L * 24 * 60 * 60 * 1000;        // 2.592.000.000: hậu tố L ở toán hạng đầu
int total = Math.addExact(a, b);                // tràn thì ném ArithmeticException
int shard = Math.floorMod(key.hashCode(), 10);  // luôn 0..9, kể cả hash âm
boolean same = Objects.equals(ownerId, userId); // Long, Integer, String: không dùng ==

int x = 5;
x = x++;                                        // x vẫn là 5: x++ trả 5 rồi gán lại
short s = 1;
s += 5;                                         // chạy: += có ép kiểu ngầm
// s = s + 5;                                   // lỗi biên dịch: s + 5 là int

String fee = switch (type) {                    // enum TxType, không default
    case TOPUP -> "0%";
    case TRANSFER -> "0,1%";
    case WITHDRAW -> "0,5%";
};
```

Switch trên `long`, `double`, `boolean` vẫn chưa được ở bản chính thức; primitive pattern ở JDK 26 vẫn là preview (JEP 530). Ngôn ngữ khác: C# có khối `checked`; Node.js dùng `BigInt` khi vượt 2^53.

::::deep[Toán tử bit và `~5`]
Mỗi cặp bit cùng vị trí: `&` ra 1 khi cả hai là 1, `|` khi ít nhất một, `^` khi khác nhau. Với `5 = 0101`, `3 = 0011`: `5 & 3 = 1`, `5 | 3 = 7`, `5 ^ 3 = 6`, `5 << 2 = 20`, `5 >> 2 = 1`.

`~5 == -6` vì `int` có 32 bit: đảo cả 28 bit 0 phía trước, ra số âm; quy tắc chung `~x == -x - 1`. Gặp ở bitmask quyền, feature flag, hash (`HashMap` dùng `h ^ (h >>> 16)`) và kiểm luỹ thừa của 2: `(n & (n - 1)) == 0`.
::::

## 4. Làm việc với AI

**Giao cho AI:** test giá trị biên (`0`, `-1`, `MIN_VALUE`, `MAX_VALUE`, `127` và `128`, `NaN`, `null`), chuyển chuỗi `if` thành switch expression.

**Tự kiểm trong code AI viết:**

- [ ] Phép nhân, cộng dồn có thể vượt 2,1 tỉ dùng `long` hoặc `Math.*Exact`.
- [ ] Không có `Math.abs(x) % n` làm chỉ số.
- [ ] Không có `==` giữa `Integer`, `Long`, `String`; bật `BoxedPrimitiveEquality` của Error Prone.
- [ ] Switch trên enum của chính service không có `default`.
- [ ] Kiểm tra khoảng số thực bắt được `NaN`.

## 5. Bài tập

### Bài 1: Hàm chọn shard

AI mô tả: "Luôn ra chỉ số không âm; đã thử 1 triệu UUID." Hệ thống có 10 shard.

```java
static int shardFor(String key, int shards) {
    return Math.abs(key.hashCode()) % shards;
}
```

Tìm input làm hàm hỏng, sửa mà không dời key nào đang có.

::::deep[Lời giải Bài 1]
`Math.abs(Integer.MIN_VALUE)` trả chính `MIN_VALUE`. Chuỗi `"polygenelubricants"` có `hashCode()` đúng bằng `Integer.MIN_VALUE`, nên hàm ra `-8` và `shards[-8]` ném `ArrayIndexOutOfBoundsException`. 1 triệu UUID gần như chắc không gặp (xác suất 1/2^32).

Đừng đổi hẳn sang `Math.floorMod`: với hash âm, hai công thức cho kết quả khác (`h = -13`: `abs` cho 3, `floorMod` cho 7), mọi key hash âm bị dời shard. Chỉ chặn đúng giá trị chưa từng lưu được:

```java
int h = key.hashCode();
if (h == Integer.MIN_VALUE) return 0;   // trước đây ném lỗi, chưa có dữ liệu ở đây
return Math.abs(h) % shards;
```
::::

### Bài 2: 403 sau refactor

Sau deploy, 403 ở `GET /orders/{id}` từ 0,1% lên 38%, bằng tỉ lệ request từ mobile. Log: `ownerId=10452 currentUserId=10452 allowed=false`. Diff: DTO đổi `long ownerId` thành `Long ownerId`. Kiểm quyền là `order.ownerId() == principal.userId()`; principal web trả `long`, mobile trả `Long`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán**: web so `Long` với `long`, Java unbox rồi so giá trị nên đúng. Mobile so `Long` với `Long`: `==` so hai object, chỉ trùng khi id trong -128..127. Test dùng id 1 đến 50 nên xanh.
- **15 phút**: rollback, hoặc hotfix `Objects.equals(...)`. Lỗi này từ chối nhầm chứ không cho phép nhầm, không có dữ liệu bị lộ.
- **Sửa gốc**: bật `BoxedPrimitiveEquality` làm lỗi build; giữ id là `long` trong domain; test kiểm quyền dùng id lớn hơn 127.
::::

## Tóm tắt

- `int` tràn quay vòng không báo lỗi: dùng `long` hoặc `Math.*Exact`.
- `%` mang dấu số bị chia; chỉ số không âm thì `Math.floorMod`.
- `==` trên object so định danh; so giá trị bằng `equals`.
- Mọi so sánh với `NaN` đều `false`.
- Tập đóng thì switch expression không `default`; "loại" dài mãi thì đa hình.

Đọc thêm: [Vòng lặp và hàm](/posts/java-co-ban-phan-2).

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
