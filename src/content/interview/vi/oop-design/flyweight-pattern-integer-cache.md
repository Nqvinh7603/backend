---
title: "Flyweight pattern là gì? Vì sao Integer cache làm `==` lúc đúng lúc sai?"
level: mid
access: pro
order: 450
subtopic: structural-patterns
tier: extended
tags: [design-pattern, structural, flyweight, memory]
posts: [wrapper-bigdecimal-va-string]
related: [java-wrapper-autoboxing-integer-cache, java-string-immutability-string-pool, java-immutable-class-design]
quiz:
  question: "`Integer a = 127, b = 127; Integer c = 128, d = 128;` Với JVM mặc định, `a == b` và `c == d` cho ra gì?"
  options:
    - "`true` và `true`, vì autoboxing luôn dùng chung object"
    - "`false` và `false`, vì `==` luôn so hai object khác nhau"
    - "`false` và `true`, vì số lớn mới được cache"
    - "`true` và `false`, vì `Integer.valueOf` chỉ cache -128..127"
  answer: 3
  why: "Autoboxing gọi `Integer.valueOf`, trả object dùng chung trong khoảng -128..127 (flyweight). 128 nằm ngoài nên là hai object mới; so giá trị thì dùng `equals`."
  wrong:
    - "Autoboxing chỉ dùng chung object trong khoảng -128..127; 128 nằm ngoài nên `c` và `d` là hai object riêng."
    - "`a` và `b` cùng trỏ tới một object trong cache của `Integer.valueOf`, nên `a == b` là `true`."
    - "Ngược lại: cache giữ các số nhỏ từ -128 tới 127, còn 128 thì tạo object mới mỗi lần."
---

## Trả lời ngắn

**Flyweight** tiết kiệm bộ nhớ bằng cách **dùng chung object cho phần giống nhau**, phần riêng truyền qua tham số. Ví dụ: `Integer.valueOf` (-128..127), String pool.

```mermaid
flowchart TD
  C["Integer.valueOf(n)"] --> Q{"n trong -128..127?"}
  Q -->|"có"| S["Trả object có sẵn trong cache"]
  Q -->|"không"| N["new Integer(n)"]
  S --> E["== tình cờ true"]
  N --> F["== false"]
```

**3 ý phải nói:**

1. Phần dùng chung phải immutable.
2. `==` chỉ tình cờ đúng, so giá trị dùng `equals`.
3. Chỉ đáng khi có hàng triệu object trùng.

## 1. Flyweight gồm những gì?

Giống thư viện cho mượn sách: cả lớp đọc chung một cuốn, mỗi người tự nhớ mình đang đọc tới trang nào.

```java
record Font(String family, int size) {}            // dùng chung, bất biến
record Glyph(char c, Font font) {}                 // chỉ vài trăm cái
void draw(Glyph g, int x, int y) { }               // x, y là phần riêng, truyền vào
```

Một triệu ký tự trên trang chỉ cần vài trăm `Glyph`.

## 2. Vì sao `==` lúc đúng lúc sai?

```java
Integer a = 127, b = 127;  a == b;   // true (cùng object trong cache)
Integer c = 128, d = 128;  c == d;   // false (hai object mới)
c.equals(d);                         // true
```

Autoboxing gọi `Integer.valueOf`. Test với id nhỏ thì qua, lên production id lớn thì hỏng. Chi tiết: [autoboxing và Integer cache](https://steelreed.com/interview/java-core/java-wrapper-autoboxing-integer-cache/).

## 3. Khi nào đáng tự viết?

- **Đáng**: hàng triệu object lặp lại cùng giá trị, đã đo heap thấy chúng chiếm phần lớn bộ nhớ.
- **Không đáng**: vài nghìn object. Cache thêm độ phức tạp, phải thread-safe, cache không giới hạn sẽ rò bộ nhớ.

## Câu hỏi nối tiếp

- **Flyweight khác Singleton?** Singleton là một instance cho cả class; flyweight là một instance cho mỗi giá trị.
- **JDK còn dùng ở đâu?** `Boolean.valueOf` (chỉ `TRUE`, `FALSE`), enum, String literal.
- **Bẫy:** "`Double.valueOf` cũng cache." Không: `Float` và `Double` không có cache.
