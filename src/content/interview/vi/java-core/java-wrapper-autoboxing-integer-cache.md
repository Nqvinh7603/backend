---
title: "Wrapper class và autoboxing là gì? Vì sao Integer a = 128, b = 128 thì a == b lại false?"
level: junior
access: free
order: 80
tags: [wrapper, autoboxing]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-double-equals-vs-equals, bigdecimal-money-floating-point]
---

## Trả lời ngắn

Wrapper (`Integer`, `Long`, `Double`…) bọc primitive thành object để dùng với collection và generics, biểu diễn được `null`, và có hàm tiện ích như `Integer.parseInt`. Autoboxing là compiler tự chèn `Integer.valueOf(x)`, unboxing là tự chèn `x.intValue()`. `Integer.valueOf` cache các giá trị -128 đến 127, nên `128 == 128` so hai object khác nhau và ra `false`; so giá trị wrapper phải dùng `equals`.

## Giải thích sâu

```java
Integer a = 127, b = 127;   a == b  // true: cùng object trong cache
Integer c = 128, d = 128;   c == d  // false: hai object khác nhau
c.equals(d)                         // true
c == 128                            // true: một vế primitive nên c bị unbox

Map<String, Integer> m = new HashMap<>();
int x = m.get("missing");           // NullPointerException khi unbox null
```

Ba bẫy chính:
- `==` trên wrapper so identity; kết quả "đúng" với số nhỏ khiến bug lọt qua test rồi hỏng ở production khi ID vượt 127.
- Unboxing `null` ném `NullPointerException`, hay gặp với `Map.get`, field entity `Integer` từ DB hoặc toán tử ba ngôi trộn `Integer` và `int`.
- Hiệu năng: không có `List<int>` vì generics chỉ nhận kiểu tham chiếu (type erasure về `Object`). Mỗi `Integer` là một object khoảng 16 byte cộng tham chiếu 4–8 byte, trong khi `int` chỉ 4 byte; vòng lặp `Long sum += i` tạo hàng triệu object rác.

`new Integer(5)` luôn tạo object mới; constructor này deprecated từ Java 9 và bị đánh dấu for removal từ Java 16 ([JEP 390](https://openjdk.org/jeps/390)); dùng `Integer.valueOf` để tận dụng cache. Cận trên cache có thể nới bằng `-XX:AutoBoxCacheMax`, nhưng không được dựa vào điều đó.

## Mẹo trả lời / Câu hỏi nối tiếp

- Dữ liệu số lớn: dùng mảng primitive, `IntStream`, hoặc thư viện như fastutil/Eclipse Collections thay cho `List<Integer>`.
- Field entity nullable trong DB thì dùng wrapper; giá trị luôn có thì dùng primitive để tránh NPE.
- Hỏi tiếp: "`Long` có cache không?" → có, cùng -128..127; `Double`/`Float` thì không.
- **Hiểu lầm thường gặp:** "`==` trên `Integer` so giá trị vì nó đúng với số nhỏ". Đó chỉ là tác dụng phụ của cache.
