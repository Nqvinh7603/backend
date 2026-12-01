---
title: "Wrapper class và autoboxing là gì? Vì sao Integer a = 128, b = 128 thì a == b lại false?"
level: junior
access: free
order: 260
subtopic: types-operators
tags: [wrapper, autoboxing]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-double-equals-vs-equals, bigdecimal-money-floating-point]
quiz:
  question: "`Integer a = 127, b = 127; Integer c = 128, d = 128;` Hai biểu thức `a == b` và `c == d` ra gì (cấu hình mặc định)?"
  options:
    - "`true` và `true`"
    - "`false` và `false`"
    - "`true` và `false`"
    - "`false` và `true`"
  answer: 2
  why: "Autoboxing gọi `Integer.valueOf`, vốn cache -128..127, nên `a` và `b` là cùng object. 128 nằm ngoài cache nên ra hai object khác nhau; so giá trị wrapper phải dùng `equals`."
---

## Trả lời ngắn

**Autoboxing** là compiler tự chèn `Integer.valueOf(x)`, mà `valueOf` **cache -128 đến 127**. Nên `128 == 128` so **hai object khác nhau** và ra `false`; so giá trị wrapper phải dùng **`equals`**.

```mermaid
flowchart TD
  A["Integer c = 128"] -->|"autoboxing"| V["Integer.valueOf(128)"]
  V -->|"trong -128..127"| K["object trong cache"]
  V -->|"ngoài khoảng"| N["object mới mỗi lần"]
  N -->|"c == d"| F["false: so identity"]
  N -->|"c.equals(d)"| T["true: so giá trị"]
```

**3 ý phải nói:**

1. **Autoboxing** = `Integer.valueOf(x)`; **unboxing** = `x.intValue()`; unboxing `null` **ném NPE** (hay gặp với `Map.get`, field entity `Integer`).
2. `Integer`/`Long`/`Short`/`Byte` **cache -128..127**; `==` trên wrapper **so identity**, nên so giá trị bằng **`equals`**.
3. Mỗi `Integer` khoảng 16 byte, `int` chỉ 4 byte: dữ liệu số lớn dùng **mảng primitive, `IntStream`**, tránh `Long sum += i` trong vòng lặp.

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

## Câu hỏi nối tiếp

- **`new Integer(5)` thì sao?** Luôn tạo object mới; deprecated từ Java 9, đánh dấu for removal từ Java 16 ([JEP 390](https://openjdk.org/jeps/390)). Dùng `Integer.valueOf`.
- **Nới cache được không?** Cận trên chỉnh bằng `-XX:AutoBoxCacheMax`, nhưng không được dựa vào nó.
- **Field entity nên dùng wrapper hay primitive?** Nullable trong DB dùng wrapper; luôn có giá trị dùng primitive để tránh NPE.
- **Bẫy:** "`==` trên `Integer` so giá trị vì nó đúng với số nhỏ." Đó chỉ là tác dụng phụ của cache.

::::deep[Thư viện collection cho primitive]
Với dữ liệu số rất lớn, thay `List<Integer>` bằng mảng primitive, `IntStream`, hoặc thư viện collection cho primitive như fastutil, Eclipse Collections. Lý do: generics chỉ nhận kiểu tham chiếu (type erasure về `Object`), nên mỗi phần tử là một object riêng trên heap.
::::
