---
title: "Java cơ bản: toán tử, rẽ nhánh và vì sao máy không tính như trên giấy"
description: "Làm chức năng ghi nhớ đăng nhập 30 ngày và vấp mấy lần liền: hạn ra số âm, số dư cũng âm, hai id bằng nhau mà == bảo khác. Mỗi lần vấp là một toán tử, rồi tới lúc chọn giữa if và switch."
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
Phép tính trong Java chạy trên số có cỡ cố định, nên nhân quá lớn thì ra số âm và chia hai số nguyên thì mất phần lẻ. Hai biến kiểu object thì so bằng `equals`, vì `==` chỉ hỏi chúng có trỏ cùng một chỗ không. Điều kiện hay khoảng giá trị thì viết `if`. Chọn theo một danh sách cố định thì `switch` dạng mũi tên giúp Java nhắc khi bạn bỏ sót.
:::

::::sheet
### Chia số nguyên và lấy phần dư với %
Chia hai số nguyên thì Java bỏ phần lẻ. Phần dư của `%` mang dấu của số bị chia nên có thể âm.

```java
17 / 5;                 // 3
-17 / 5;                // -3, cắt về phía 0
-17 % 5;                // -2, dấu theo số bị chia
Math.floorMod(-17, 5);  // 3, số dư không âm
```

### So sánh bằng ==, equals và ngắn mạch với &&
Với object, `==` so địa chỉ còn `equals` so nội dung. `&&` và `||` **ngắn mạch**, tức vế phải chỉ chạy khi cần.

- `Integer` 127 `==` 127 là `true` nhờ cache
- `Integer` 128 `==` 128 là `false`
- Luôn so wrapper và `String` bằng `equals`
- `user != null && user.isActive()` không lỗi khi `user` là `null`

### Toán tử ++ và tràn số int
`a++` trả giá trị cũ, `++a` trả giá trị mới. `int` có 32 bit lưu theo **bù hai**, khi tràn thì số quay vòng mà không báo lỗi.

| Biểu thức | Kết quả |
| --- | --- |
| `x = x++` | `x` giữ nguyên |
| `Integer.MAX_VALUE + 1` | `MIN_VALUE` |
| `~5` | `-6`, vì `~x == -x - 1` |

### Chọn giữa if và switch expression
`if` dùng cho mọi điều kiện, kể cả khoảng giá trị. **Switch expression** (từ Java 14) chọn theo giá trị cụ thể và được compiler kiểm đủ trường hợp.

```mermaid
flowchart TD
  A{"Rẽ nhánh theo gì?"} -->|"Khoảng, điều kiện"| B["if / else if"]
  A -->|"Giá trị cụ thể"| C["switch expression"]
  A -->|"Kiểu, Java 21"| D["pattern switch"]
  A -->|"Loại, dài mãi"| E["Đa hình"]
```

### Switch dạng mũi tên và pattern matching
Dạng mũi tên không cần `break`. Từ Java 21, switch chọn được theo kiểu, kèm điều kiện `when`.

```java
String name = switch (day) {
  case 1 -> "Chủ nhật";
  case 2, 3, 4, 5, 6, 7 -> "Thứ " + day;
  default -> throw new IllegalArgumentException();
};
```

### Ghi nhớ
- Cần phần dư không âm thì dùng `Math.floorMod`.
- Với `short s`, `s += 1` tự ép kiểu còn `s = s + 1` lỗi biên dịch.
- `long`, `double`, `boolean` không dùng được ở switch cổ điển.
- Nhánh theo loại đối tượng dài dần thì chuyển sang đa hình.
### Điểm phỏng vấn
- `Integer a = 128, b = 128; a == b`? → `false`, vì cache chỉ có từ -128 tới 127.
- `count++` nhiều thread có an toàn không? → Không, hãy dùng `AtomicInteger`.
- Switch expression hơn switch cổ điển ở đâu? → Trả về giá trị và được kiểm đủ trường hợp.
### Lỗi thường gặp
- Quên `break` ở switch cổ điển nên code chạy tiếp xuống case dưới.
- Viết `flag ? 1 : nullableInteger`, gặp `null` thì ném `NullPointerException`.
- Kiểm điểm bằng `score < 0 || score > 10` nên bỏ sót `NaN`.
::::

Trang đăng nhập có ô "ghi nhớ tôi 30 ngày". Khách tick vào, đăng nhập xong, bấm sang trang khác là bị bắt đăng nhập lại, ai cũng vậy. Hạn được tính bằng mili giây, tức một phần nghìn giây:

```java
long ttl = 30 * 24 * 60 * 60 * 1000;    // -1702967296
```

Lúc viết, người ta chỉ thử với 1 ngày và được 86.400.000, đúng. Với 30 ngày thì ra số âm, tức là hạn đã qua từ trước khi khách đăng nhập. Dấu `*` là một toán tử (operator), ký hiệu bảo máy làm một phép tính. Toán tử của Java có vài luật khác với phép tính trên giấy.

## Phép nhân int bị tràn số dù gán vào biến long

`ttl` là `long`, chứa được số rất lớn, nên dòng trên trông không có gì sai. Nhưng Java tính vế phải trước. Cả năm số ở đó đều là `int`, kiểu số nguyên chỉ chứa tới khoảng 2,1 tỷ, nên phép nhân cũng làm trong cỡ `int`. Kết quả đáng lẽ là 2,592 tỷ, không vừa nên quay vòng sang số âm. Kết quả đã sai trước khi được gán vào `ttl`.

Cho số đầu tiên là `long` thì cả phép nhân làm trong cỡ `long`: `30L * 24 * 60 * 60 * 1000` ra `2592000000`. Trong code thật mình viết `Duration.ofDays(30).toMillis()`, khỏi nhân tay. Vì sao số lại quay vòng thì [phần 3](https://steelreed.com/posts/bien-va-kieu-du-lieu-java/) đã nói.

Phép chia cũng theo kiểu của hai bên. `7 / 2` là 3, phần lẻ bị bỏ. Muốn 3,5 thì một bên phải là số có phần lẻ, như `7 / 2.0`.

## Toán tử % trả về số âm khi số bị chia âm

Số người đang đăng nhập nhiều dần, team chia dữ liệu đăng nhập ra 10 ngăn (shard), đánh số từ 0 tới 9, để mỗi ngăn chứa ít hơn. Muốn biết một khách thuộc ngăn nào thì lấy một con số của khách chia cho 10 và giữ phần dư, bằng toán tử `%`. `57 % 10` là 7, vậy vào ngăn 7.

Con số đó tính từ tên đăng nhập bằng `hashCode()`, một hàm biến chuỗi chữ thành số nguyên. Nó có thể ra số âm:

```java
-7 % 10;                // -7
Math.floorMod(-7, 10);  // 3
```

Phần dư trong Java mang dấu của số đem chia. Không có ngăn nào số -7, nên chương trình dừng với `Index -7 out of bounds for length 10`. Python thì cho ra 3. Cần phần dư luôn từ 0 trở lên thì dùng `Math.floorMod`.

## Toán tử == so sánh sai hai biến Long lớn hơn 127

Khách mở danh sách thiết bị đang đăng nhập của mình. Code phải kiểm người xem có đúng là chủ không:

```java
Long ownerId = 128L, userId = 128L;
ownerId == userId;                  // false
Objects.equals(ownerId, userId);    // true
```

`long` viết thường chứa thẳng con số, nên `==` so hai con số. `Long` viết hoa là một object, biến chỉ giữ địa chỉ của object đó, và `==` so hai địa chỉ. Ở đây có hai object nằm hai nơi, cùng chứa 128.

Lỗi này khó phát hiện vì với số 127 thì `==` lại ra `true`. Java giữ sẵn object cho các số từ -128 tới 127 rồi dùng chung, nên test với id 5, id 12 đều đúng, tới id 128 mới sai. Với object, kể cả `String`, mình luôn dùng `equals`, hoặc `Objects.equals` khi một trong hai có thể là `null`, tức là chưa trỏ tới đâu.

Ghép nhiều phép so thì dùng `&&` (và), `||` (hoặc). Java đọc từ trái sang và dừng ngay khi biết chắc kết quả, gọi là ngắn mạch (short-circuit). Vì vậy `user != null && user.isActive()` an toàn: `user` là `null` thì nửa sau không chạy.

## Biểu thức switch bắt xử lý đủ các giá trị của enum

Yêu cầu đổi: trên web nhớ 30 ngày, trên điện thoại 90 ngày, còn máy dùng chung ở quầy chỉ một ngày. Khi chọn theo một danh sách giá trị cố định như vậy, mình viết `switch`:

```java
enum Device { WEB, PHONE, SHARED }      // enum: kiểu chỉ có đúng các giá trị này

int days = switch (device) {
    case WEB -> 30;
    case PHONE -> 90;
    case SHARED -> 1;
};
```

Vài tháng sau có người thêm `TV` vào `Device` mà quên đoạn này. Java không biên dịch và báo `the switch expression does not cover all possible input values`, nghĩa là còn giá trị chưa được xử lý. Được nhắc như vậy vì đoạn trên không có nhánh `default`, nhánh dành cho mọi trường hợp còn lại. Có `default -> 30` thì TV lặng lẽ được 30 ngày.

Code cũ hay viết `case WEB:` với dấu hai chấm. Dạng đó cần `break` ở cuối mỗi nhánh, nếu quên thì chương trình chạy tiếp xuống nhánh dưới.

`if` hợp với khoảng và điều kiện ghép, như `if (days > 30 && !trusted)`. Còn khi cùng một bộ nhánh phải chép ở nhiều nơi, hoặc mỗi nhánh dài cả chục dòng, thì tới lúc tách mỗi loại ra một class, xem bài [đa hình](https://steelreed.com/posts/ke-thua-dong-goi-va-da-hinh/).

## Bài tập

### Bài 1: Sửa hàm chọn ngăn dùng Math.abs và hashCode

AI viết hàm chọn ngăn, kèm câu "luôn ra số không âm, đã thử 1 triệu chuỗi ngẫu nhiên". `Math.abs` là hàm lấy giá trị tuyệt đối. Hệ thống có 10 ngăn và đã chạy được vài tháng.

```java
static int shardFor(String key, int shards) {
    return Math.abs(key.hashCode()) % shards;
}
```

Vẫn có một giá trị làm nó hỏng. Tìm ra, rồi sửa mà không làm khách nào đang có bị chuyển ngăn.

::::deep[Lời giải Bài 1]
`int` âm được tới -2.147.483.648 nhưng dương chỉ tới 2.147.483.647, nên số nhỏ nhất không có số đối. `Math.abs(Integer.MIN_VALUE)` trả lại chính nó, vẫn âm. Chuỗi `"polygenelubricants"` có `hashCode()` đúng bằng số đó, và hàm trả về `-8`. Thử 1 triệu chuỗi ngẫu nhiên gần như chắc chắn không gặp, vì xác suất mỗi lần là 1 trên 2^32.

Đổi cả hàm sang `Math.floorMod` thì hết lỗi nhưng lại chuyển ngăn: với hash là -13, cách cũ ra 3, `floorMod` ra 7. Mọi khách có hash âm sẽ bị tìm nhầm chỗ. Chỉ nên chặn đúng giá trị hỏng:

```java
int h = key.hashCode();
if (h == Integer.MIN_VALUE) return 0;   // trước đây luôn lỗi, nên chưa có dữ liệu nào ở đây
return Math.abs(h) % shards;
```

Làm hệ thống mới từ đầu thì dùng `floorMod` luôn.
::::

### Bài 2: Lỗi 403 sau khi đổi long thành Long

Sau một lần cập nhật, tỉ lệ request xem đơn hàng bị trả lỗi 403 (không có quyền) tăng từ 0,1% lên 38%, đúng bằng phần khách dùng điện thoại. Log ghi `ownerId=10452 currentUserId=10452 allowed=false`. Thay đổi duy nhất là `long ownerId` thành `Long ownerId`. Code kiểm quyền là `order.ownerId() == principal.userId()`, trong đó `userId()` của web trả `long`, của điện thoại trả `Long`. Vì sao web không sao, và bạn sửa thế nào?

::::deep[Lời giải Bài 2]
Trên web, một bên là `Long`, một bên là `long`. Java lấy con số trong `Long` ra rồi so hai số, nên đúng. Trên điện thoại cả hai bên là `Long`, `==` so hai địa chỉ và chỉ đúng với id tới 127. Test dùng id từ 1 tới 50 nên vẫn qua.

Trước mắt thì quay về bản cũ, hoặc sửa nhanh thành `Objects.equals(...)`. Lỗi này từ chối nhầm người có quyền, không để lộ đơn của ai.

Sửa cho khỏi lặp lại: giữ id là `long` trong code của mình, test bằng id lớn hơn 127, và bật luật `BoxedPrimitiveEquality` của Error Prone (công cụ tìm lỗi lúc biên dịch) để `==` giữa hai `Long` thành lỗi build.
::::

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
