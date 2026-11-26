---
title: "String, StringBuilder và StringBuffer khác nhau thế nào? Vì sao nối chuỗi bằng + trong vòng lặp chậm?"
level: mid
access: free
order: 220
tags: [string, performance]
posts: [wrapper-bigdecimal-va-string, mang-va-chuoi-java]
related: [java-string-immutability-string-pool, java-arrays-length-compare-copy]
---

## Trả lời ngắn

`String` bất biến; `StringBuilder` sửa được, không thread-safe, nhanh nhất; `StringBuffer` sửa được, các method `synchronized` nên chậm hơn và gần như không còn lý do dùng. Nối `+` trong vòng lặp mỗi lượt tạo một String mới và copy toàn bộ nội dung cũ, nên n lượt tốn O(n²) thời gian và rất nhiều rác cho GC. Dùng `StringBuilder` một lần ngoài vòng lặp, hoặc `String.join`/`Collectors.joining`.

## Giải thích sâu

```java
String s = "";
for (String item : items) s += item + ",";   // mỗi lượt: builder mới + copy toàn bộ

StringBuilder sb = new StringBuilder(items.size() * 16); // ước lượng dung lượng trước
for (String item : items) sb.append(item).append(',');
String result = sb.toString();

String joined = String.join(",", items);     // gọn nhất cho trường hợp đơn giản
```

Một biểu thức `a + b + c` trên một dòng thì không sao: từ Java 9 compiler dùng `invokedynamic` (`StringConcatFactory`) để ghép tối ưu. Vấn đề chỉ ở việc nối lặp đi lặp lại vào cùng một biến.

`StringBuilder` bên trong là mảng byte có dung lượng; đầy thì cấp mảng mới khoảng gấp đôi và copy, nên `append` có chi phí O(1) khấu hao. Đặt dung lượng ban đầu hợp lý tránh được nhiều lần copy.

`StringBuffer` thread-safe từng method, nhưng chuỗi nhiều `append` từ nhiều thread vẫn có thể xen kẽ; thực tế builder hầu như luôn là biến cục bộ trong một thread.

### File CSV vài triệu dòng

Đừng build cả file thành một String rồi mới ghi: vài triệu dòng có thể chiếm hàng trăm MB, cộng thêm bản copy khi `toString()`. Hãy stream: ghi từng dòng qua `BufferedWriter` (hoặc thẳng vào `OutputStream` của HTTP response), đọc dữ liệu theo trang hoặc cursor, và thoát ký tự đặc biệt bằng thư viện CSV.

## Mẹo trả lời / Câu hỏi nối tiếp

- Log: dùng placeholder `log.debug("id={}", id)` để không nối chuỗi khi log level tắt.
- Hỏi tiếp: "Có nên dùng chung một `StringBuilder` giữa các thread?" → không, mỗi thread một instance.
- Ý Senior: đo bằng JMH thay vì đoán; nêu được độ phức tạp O(n²) và áp lực GC.
- **Hiểu lầm thường gặp:** "Mọi phép `+` đều chậm". Nối trong một biểu thức được compiler tối ưu, chỉ nối dồn trong vòng lặp mới tệ.
