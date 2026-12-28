---
title: "String, StringBuilder và StringBuffer khác nhau thế nào? Vì sao nối chuỗi bằng + trong vòng lặp chậm?"
level: mid
access: pro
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
  why: "String immutable nên mỗi `+=` copy toàn bộ chuỗi cũ sang object mới. `StringBuilder` append O(1) khấu hao; `StringBuffer` mới là bản `synchronized`, không phải `+=`."
  wrong:
    - "`+=` không lấy khoá nào; class có method `synchronized` là `StringBuffer`."
    - "Chuỗi tạo lúc chạy bằng `+=` nằm trên heap thường, không vào pool; pool chỉ giữ literal và chuỗi đã `intern()`."
    - "Nối chuỗi không dùng reflection; compiler dịch nó thành `StringBuilder` hoặc `invokedynamic` tuỳ bản Java."
---

## Trả lời ngắn

`String` không sửa được. `StringBuilder` sửa được, dùng để nối nhiều lần. `StringBuffer` giống vậy nhưng có khoá, nay hiếm dùng.

```mermaid
flowchart TD
  L["s += item ở lượt k"] --> N["String mới"]
  N --> C["copy k phần cũ"]
  C -->|"n lượt"| Q["O(n²) + nhiều rác"]
  B["sb.append(item)"] -->|"mảng đầy thì gấp đôi"| A["O(1) khấu hao"]
```

**3 ý phải nói:**

1. `s += x` trong vòng lặp copy lại cả chuỗi mỗi lượt.
2. Nối nhiều lần thì dùng `StringBuilder`.
3. `a + b + c` trong một dòng đã được tối ưu sẵn.

## 1. Vì sao `s += item` trong vòng lặp là O(n²)

`String` không nới ra được, nên `s += item` phải tạo chuỗi mới rồi chép toàn bộ phần cũ sang. Với 10.000 dòng, mỗi dòng 10 ký tự, cộng hết các lượt là khoảng 500 triệu ký tự bị chép lại, để ra một chuỗi dài 100.000.

```java
String s = "";
for (String item : items) s += item;          // chậm, nhiều rác
StringBuilder sb = new StringBuilder();
for (String item : items) sb.append(item);    // nhanh
String joined = String.join(",", items);      // gọn nhất khi cần dấu phân cách
```

Tăng số dòng gấp đôi thì phần chép tăng gấp bốn, đó là O(n²).

## 2. `StringBuilder` nới mảng bên trong như thế nào

`StringBuilder` giữ một mảng dài hơn phần chữ đang có. `append` ghi tiếp vào chỗ trống, không đụng tới phần cũ. Hết chỗ thì cấp mảng khoảng gấp đôi và chép sang một lần, nên tính trung bình mỗi lần `append` vẫn rẻ.

Biết trước độ dài thì khai luôn, ví dụ `new StringBuilder(100_000)`, để khỏi phải nới.

## 3. Vì sao `StringBuffer` hiếm khi cần

Mọi method của `StringBuffer` đều `synchronized`. Nhưng chuỗi thường được dựng trong một method, bằng một biến cục bộ, không thread nào khác thấy, nên khoá đó thừa. Gặp trong code cũ thì đổi sang `StringBuilder` được, miễn là biến không bị chia sẻ giữa các thread.

## Câu hỏi nối tiếp

- **Ghi log thế nào cho khỏi nối chuỗi thừa?** Dùng `log.debug("id={}", id)`: log tắt thì không nối.
- **Dùng chung một `StringBuilder` giữa nhiều thread được không?** Không, chữ có thể mất hoặc lẫn vào nhau; mỗi thread tự tạo một cái.
- **Bẫy:** Đổi cả `"Xin chào " + name` sang `StringBuilder` chỉ làm code khó đọc hơn. Compiler đã lo phép nối trong một dòng, chỉ nối dồn qua vòng lặp mới đáng sửa.
