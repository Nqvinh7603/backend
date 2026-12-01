---
title: "String, StringBuilder và StringBuffer khác nhau thế nào? Vì sao nối chuỗi bằng + trong vòng lặp chậm?"
level: mid
access: free
order: 330
subtopic: strings-equality
tags: [string, performance]
posts: [wrapper-bigdecimal-va-string, mang-va-chuoi-java]
related: [java-string-immutability-string-pool, java-arrays-length-compare-copy]
quiz:
  question: "Nối 10.000 dòng bằng `s += line` trong vòng lặp rất chậm. Vì sao?"
  options:
    - "Vì `+=` trên String là `synchronized`, mỗi lượt phải lấy khoá"
    - "Mỗi lượt tạo String mới và copy toàn bộ, thành O(n²)"
    - "Vì string pool bị đầy nên mỗi lượt phải chờ GC dọn"
    - "Vì `+=` gọi reflection để nối chuỗi"
  answer: 1
  why: "String bất biến nên mỗi `+=` copy toàn bộ chuỗi cũ sang object mới. `StringBuilder` append O(1) khấu hao; `StringBuffer` mới là bản `synchronized`, không phải `+=`."
---

## Trả lời ngắn

**`String` bất biến**; **`StringBuilder` sửa được, không thread-safe, nhanh nhất**; **`StringBuffer` sửa được, `synchronized`**, gần như không còn lý do dùng. Nối `+` trong vòng lặp **mỗi lượt tạo String mới và copy toàn bộ**: **O(n²)**.

```mermaid
flowchart TD
  L["s += item ở lượt k"] --> N["String mới"]
  N --> C["copy k phần cũ"]
  C -->|"n lượt"| Q["O(n²) + nhiều rác"]
  B["sb.append(item)"] -->|"mảng đầy thì gấp đôi"| A["O(1) khấu hao"]
```

**3 ý phải nói:**

1. **`String` bất biến**; **`StringBuilder`** sửa được, không thread-safe, nhanh nhất; **`StringBuffer`** method `synchronized`, gần như không còn dùng.
2. `+=` trong vòng lặp **tạo String mới và copy toàn bộ** mỗi lượt: **O(n²)**; còn `a + b + c` trong một biểu thức thì compiler tối ưu sẵn (`invokedynamic`, Java 9+).
3. `StringBuilder` là mảng có **capacity** (mặc định 16), đầy thì gấp đôi nên `append` **O(1) khấu hao**; nối danh sách dùng `String.join`/`Collectors.joining`.

## 1. Ba class khác nhau thế nào?

| Tiêu chí | `String` | `StringBuilder` | `StringBuffer` |
|---|---|---|---|
| Sửa được | Không | Có | Có |
| Thread-safe | Có (vì bất biến) | Không | Có (từng method) |
| Tốc độ nối | Chậm trong vòng lặp | Nhanh nhất | Chậm hơn builder |
| Dùng khi | giá trị cố định, key của map | nối chuỗi cục bộ | gần như không còn |
| Có từ | Java 1.0 | Java 5 | Java 1.0 |

## 2. Vì sao `+` trong vòng lặp chậm?

```java
String s = "";
for (String item : items) s += item + ",";   // mỗi lượt: object mới + copy toàn bộ

StringBuilder sb = new StringBuilder(items.size() * 16);   // ước lượng dung lượng
for (String item : items) sb.append(item).append(',');
String result = sb.toString();

String joined = String.join(",", items);     // gọn nhất cho trường hợp đơn giản
```

Lượt thứ k copy k phần, tổng cộng 1 + 2 + ... + n = **O(n²)**.

## 3. Có phải mọi phép `+` đều chậm?

Không. **`a + b + c` trong một biểu thức** được compiler tối ưu: từ Java 9 dùng `invokedynamic` (`StringConcatFactory`). Chỉ **nối dồn vào cùng một biến qua nhiều lượt** mới tệ.

## 4. `StringBuilder` bên trong ra sao?

- Là **mảng byte có dung lượng** (capacity): mặc định 16, `new StringBuilder("Hello")` là 16 + 5 = 21.
- Đầy thì cấp mảng mới khoảng gấp đôi rồi copy, nên `append` là **O(1) khấu hao**.
- Đặt dung lượng ban đầu hợp lý để tránh nhiều lần copy.

```java
var sb = new StringBuilder("Hello");
sb.append(" World");    // "Hello World"
sb.insert(5, ",");      // "Hello, World"
sb.reverse();           // "dlroW ,olleH" (sửa tại chỗ, trả về chính sb)
```

## Câu hỏi nối tiếp

- **Xuất file CSV vài triệu dòng?** Đừng build cả file thành một String (hàng trăm MB, thêm bản copy khi `toString()`). Ghi từng dòng qua `BufferedWriter` hoặc thẳng vào `OutputStream` của response, đọc dữ liệu theo trang/cursor, thoát ký tự đặc biệt bằng thư viện CSV.
- **Log thế nào để không nối chuỗi thừa?** Placeholder `log.debug("id={}", id)`: không nối khi log level tắt.
- **Dùng chung `StringBuilder` giữa các thread?** Không, mỗi thread một instance. `StringBuffer` thread-safe từng method nhưng chuỗi nhiều `append` từ nhiều thread vẫn có thể xen kẽ.
- **Vậy khi nào cần `StringBuffer`?** Gần như chỉ khi API cũ bắt buộc (vd. `Matcher.appendReplacement` trước Java 9). Nhiều thread cùng ghi một chuỗi là dấu hiệu thiết kế sai: mỗi thread tự build rồi gộp kết quả, hoặc dùng logger.
- **Bẫy:** "Mọi phép `+` đều chậm." Chỉ nối dồn trong vòng lặp mới tệ.
