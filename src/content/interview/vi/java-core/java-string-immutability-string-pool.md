---
title: "Vì sao String bất biến? String pool là gì, new String(\"abc\") tạo mấy object?"
level: junior
access: free
order: 100
tags: [string, immutability, memory]
posts: [wrapper-bigdecimal-va-string]
related: [string-vs-stringbuilder-vs-stringbuffer, java-double-equals-vs-equals, java-immutable-class-design]
---

## Trả lời ngắn

`String` bất biến để có thể dùng chung an toàn trong string pool, để thread-safe mà không cần khoá, để cache được `hashCode` (rất quan trọng khi làm key `HashMap`), và để giá trị nhạy cảm như tên file, URL, class name không bị sửa ngầm sau khi đã kiểm tra. `new String("abc")` tạo tối đa 2 object: literal `"abc"` trong pool (nếu chưa có, lúc class được nạp) và một object mới trên heap mỗi lần chạy.

## Giải thích sâu

```java
String s1 = "abc";              // lấy từ pool
String s2 = "abc";              // cùng object với s1
String s3 = new String("abc");  // object mới trên heap
String s4 = s3.intern();        // trả về object trong pool
s1 == s2;  // true
s1 == s3;  // false
s1 == s4;  // true

String t = s1;
s1 = s1 + "d";                  // tạo object mới "abcd", t vẫn là "abc"
```

Cách String đạt được bất biến: class `final` (không ai kế thừa để phá), mảng ký tự bên trong `private final` và không bao giờ lộ ra ngoài, mọi method "sửa" (`replace`, `toUpperCase`, `substring`) đều trả về object mới.

String pool nằm trên heap từ Java 7 (trước đó ở PermGen), nên được GC dọn như object thường. Từ Java 9, Compact Strings lưu chuỗi Latin-1 bằng 1 byte mỗi ký tự thay vì 2, tiết kiệm đáng kể bộ nhớ.

`intern()` hữu ích khi có hàng triệu chuỗi trùng lặp với tập giá trị nhỏ (mã quốc gia, trạng thái), nhưng tra pool có chi phí; thường bật `-XX:+UseStringDeduplication` với G1 là đủ và an toàn hơn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Vì sao mật khẩu nên để trong `char[]` thay vì `String`?" → mảng xoá được sau khi dùng, còn String nằm trong bộ nhớ tới khi GC và có thể lộ qua heap dump.
- Hỏi tiếp: "Nối chuỗi trong vòng lặp thì sao?" → mỗi lần tạo object mới, dùng `StringBuilder`.
- Ý Senior: hash được cache nên String là key `HashMap` rất rẻ; key mutable thì ngược lại, có thể mất phần tử trong map.
- **Hiểu lầm thường gặp:** "`s = s + "d"` sửa chuỗi cũ". Nó tạo chuỗi mới và gán lại tham chiếu.
