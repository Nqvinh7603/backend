---
title: "Wrapper class và autoboxing là gì? Vì sao Integer a = 128, b = 128 thì a == b lại false?"
level: junior
access: free
order: 260
subtopic: types-operators
tags: [wrapper, autoboxing]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-double-equals-vs-equals, bigdecimal-money-floating-point]
---

## Trả lời ngắn

**Wrapper** (`Integer`, `Long`, `Double`...) bọc primitive thành object để dùng với collection và generics, và biểu diễn được `null`. **Autoboxing** là compiler tự chèn `Integer.valueOf(x)`; **unboxing** tự chèn `x.intValue()`. `Integer.valueOf` **cache -128 đến 127**, nên `128 == 128` so hai object khác nhau và ra `false`. So giá trị wrapper phải dùng **`equals`**.

## 1. Vì sao 127 thì `true` mà 128 thì `false`?

```java
Integer a = 127, b = 127;   a == b;      // true (cùng object trong cache)
Integer c = 128, d = 128;   c == d;      // false (hai object khác nhau)
c.equals(d);                             // true
c == 128;                                // true (một vế primitive nên c bị unbox)
```

`==` trên wrapper **so identity** (cùng object hay không). Đúng với số nhỏ chỉ là tác dụng phụ của cache.

## 2. Wrapper dùng để làm gì?

- **Collection và generics**: không có `List<int>`, chỉ có `List<Integer>`.
- **Biểu diễn `null`**: field entity nullable trong DB.
- **Hàm tiện ích**: `Integer.parseInt`, `Integer.MAX_VALUE`.

## 3. Ba bẫy chính là gì?

- **`==` so identity**: test với ID nhỏ thì qua, production ID vượt 127 thì hỏng.
- **Unboxing `null` ném NPE**: hay gặp với `Map.get`, field entity `Integer`, toán tử ba ngôi trộn `Integer` và `int`.
- **Hiệu năng**: mỗi `Integer` khoảng 16 byte cộng tham chiếu 4–8 byte, `int` chỉ 4 byte; vòng lặp `Long sum += i` tạo hàng triệu object rác.

```java
Map<String, Integer> m = new HashMap<>();
int x = m.get("missing");   // NullPointerException khi unbox null
```

## 4. Wrapper nào có cache?

| Kiểu | Cache |
|---|---|
| `Integer`, `Long`, `Short`, `Byte` | -128..127 |
| `Character` | 0..127 |
| `Boolean` | `TRUE`, `FALSE` |
| `Double`, `Float` | Không |

## Tóm tắt

- Autoboxing = `valueOf`; unboxing = `xxxValue()`.
- `Integer` cache -128..127; `==` ngoài khoảng đó ra `false`.
- So wrapper bằng `equals`.
- Unboxing `null` ném NPE.
- Dữ liệu số lớn: mảng primitive, `IntStream`.

## Câu hỏi nối tiếp

- **`new Integer(5)` thì sao?** Luôn tạo object mới; deprecated từ Java 9, đánh dấu for removal từ Java 16 ([JEP 390](https://openjdk.org/jeps/390)). Dùng `Integer.valueOf`.
- **Nới cache được không?** Cận trên chỉnh bằng `-XX:AutoBoxCacheMax`, nhưng không được dựa vào nó.
- **Field entity nên dùng wrapper hay primitive?** Nullable trong DB dùng wrapper; luôn có giá trị dùng primitive để tránh NPE.
- **Bẫy:** "`==` trên `Integer` so giá trị vì nó đúng với số nhỏ." Đó chỉ là tác dụng phụ của cache.

::::deep[Thư viện collection cho primitive]
Với dữ liệu số rất lớn, thay `List<Integer>` bằng mảng primitive, `IntStream`, hoặc thư viện collection cho primitive như fastutil, Eclipse Collections. Lý do: generics chỉ nhận kiểu tham chiếu (type erasure về `Object`), nên mỗi phần tử là một object riêng trên heap.
::::
