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

**`String`** không sửa được; **`StringBuilder`** sửa được và nhanh nhất; **`StringBuffer`** giống Builder nhưng có khoá, gần như không còn dùng.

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

## 1. Ba class khác nhau thế nào?

| | `String` | `StringBuilder` | `StringBuffer` |
|---|---|---|---|
| Sửa được | Không | Có | Có |
| An toàn nhiều thread | Có | Không | Có (có khoá) |
| Dùng khi | giá trị cố định | nối chuỗi | hầu như không |

## 2. Vì sao `+=` trong vòng lặp chậm?

Giống mỗi lần thêm một chữ lại chép tay cả trang giấy sang trang mới: lượt sau chép nhiều hơn lượt trước.

```java
String s = "";
for (String item : items) s += item;          // chậm, nhiều rác
StringBuilder sb = new StringBuilder();
for (String item : items) sb.append(item);    // nhanh
String joined = String.join(",", items);      // gọn nhất
```

## 3. `StringBuilder` nhanh nhờ đâu?

- Bên trong là một mảng có chỗ trống dư; thêm chữ chỉ ghi vào chỗ trống.
- Hết chỗ thì cấp mảng gấp đôi, nên trung bình mỗi lần `append` rất rẻ.

## Câu hỏi nối tiếp

- **Ghi log thế nào cho khỏi nối chuỗi thừa?** Dùng `log.debug("id={}", id)`: log tắt thì không nối.
- **Dùng chung một `StringBuilder` giữa nhiều thread được không?** Không; mỗi thread tự tạo một cái.
- **Bẫy:** "Mọi phép `+` đều chậm." Chỉ nối dồn trong vòng lặp mới chậm.
