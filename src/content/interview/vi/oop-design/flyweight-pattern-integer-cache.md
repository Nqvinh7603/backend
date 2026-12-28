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

Flyweight dùng chung một object cho các giá trị giống nhau để tiết kiệm bộ nhớ. `Integer.valueOf` làm vậy từ -128 tới 127, nên `==` chỉ đúng trong khoảng này.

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
2. So giá trị `Integer` bằng `equals`, không dùng `==`.
3. Chỉ đáng tự viết khi có rất nhiều object trùng.

## 1. `Integer` cache làm `==` đúng với 127, sai với 128

Test so hai id kiểu `Integer` bằng `==`, dữ liệu mẫu toàn id nhỏ nên test xanh. Lên production, id vượt 127 và phép so trả `false` dù hai số bằng nhau.

```java
Integer a = 127, b = 127;  a == b;   // true (cùng object trong cache)
Integer c = 128, d = 128;  c == d;   // false (hai object mới)
c.equals(d);                         // true
```

Khi gán `127` cho biến `Integer`, compiler gọi `Integer.valueOf(127)` và nhận object có sẵn trong cache. Số 128 nằm ngoài cache nên mỗi lần gọi tạo một object mới. Vì `==` so tham chiếu, kết quả phụ thuộc vào cache. Xem thêm [autoboxing và Integer cache](https://steelreed.com/interview/java-core/java-wrapper-autoboxing-integer-cache/).

## 2. Tách phần dùng chung khỏi toạ độ của từng ký tự

Một văn bản triệu ký tự chỉ có vài trăm cặp ký tự và font khác nhau. Mỗi cặp giữ một `Glyph`, còn toạ độ thì truyền vào lúc vẽ:

```java
record Font(String family, int size) {}            // dùng chung, bất biến
record Glyph(char c, Font font) {}                 // chỉ vài trăm cái
void draw(Glyph g, int x, int y) { }               // x, y là phần riêng, truyền vào
```

`Glyph` phải immutable. Nếu sửa được cỡ chữ trên một `Glyph`, mọi vị trí đang dùng nó đều đổi theo.

## 3. Đo heap trước khi tự viết cache

Mở heap dump xem các object trùng giá trị chiếm bao nhiêu. Nếu có hàng triệu cái và chúng chiếm phần lớn heap thì nên làm. Vài nghìn object thì bỏ qua, vì cache phải thread-safe và cần giới hạn kích thước để không rò bộ nhớ.

## Câu hỏi nối tiếp

- **Flyweight khác Singleton?** Singleton có một instance cho cả class. Flyweight có một instance cho mỗi giá trị.
- **JDK còn dùng ở đâu?** `Boolean.valueOf` chỉ trả `TRUE` hoặc `FALSE`; String literal giống nhau dùng chung object trong String pool.
- **Bẫy:** Đừng suy từ `Integer` ra mọi wrapper. `Float` và `Double` không có cache, nên hai lần boxing `1.0` có thể cho hai object khác nhau.
