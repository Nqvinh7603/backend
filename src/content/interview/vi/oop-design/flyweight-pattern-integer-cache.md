---
title: "Flyweight pattern là gì? Vì sao Integer cache làm `==` lúc đúng lúc sai?"
level: mid
access: free
order: 450
subtopic: structural-patterns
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
---

## Trả lời ngắn

**Flyweight** tiết kiệm bộ nhớ bằng cách **dùng chung object cho phần state giống nhau**: phần dùng chung (**intrinsic**) phải **immutable**, phần riêng từng chỗ (**extrinsic**) truyền vào qua tham số. JDK làm vậy với `Integer.valueOf` (-128..127), String pool, `Boolean.valueOf`.

```mermaid
flowchart TD
  C["Integer.valueOf(n)"] --> Q{"n trong -128..127?"}
  Q -->|"có"| S["Trả object có sẵn trong cache"]
  Q -->|"không"| N["new Integer(n)"]
  S --> E["== tình cờ true"]
  N --> F["== false"]
```

**3 ý phải nói:**

1. Tách state: **intrinsic** (dùng chung, immutable) nằm trong flyweight; **extrinsic** (vị trí, số lượng…) người gọi truyền vào.
2. Object được chia sẻ nên **`==` chỉ tình cờ đúng**; so giá trị wrapper và `String` luôn dùng **`equals`**.
3. Chỉ đáng khi có **hàng triệu object trùng state** và đã đo heap; còn lại là tối ưu sớm.

## 1. Flyweight gồm những gì?

- **Flyweight**: object immutable giữ state dùng chung.
- **Factory có cache**: `valueOf(...)`/`of(...)` trả object có sẵn thay vì `new`.
- **Extrinsic state**: không lưu trong flyweight, truyền vào lúc gọi.

```java
record Font(String family, int size) {}                     // intrinsic, dùng chung
record Glyph(char c, Font font) {}                          // flyweight: chỉ ~100 cái
void draw(Glyph g, int x, int y) { /* x, y là extrinsic */ }
```

Một triệu ký tự trên trang chỉ cần vài trăm `Glyph`, không phải một triệu.

## 2. JDK dùng flyweight ở đâu?

| API | Dùng chung gì |
|---|---|
| `Integer/Long/Short/Byte.valueOf` | -128..127 (`Character`: 0..127) |
| `Boolean.valueOf` | chỉ hai object `TRUE`, `FALSE` |
| String literal, `intern()` | mỗi nội dung chuỗi một object trong pool |
| `Currency.getInstance`, enum | mỗi giá trị đúng một instance |

## 3. Vì sao `==` hỏng?

```java
Integer a = 127, b = 127;  a == b;       // true (cùng object trong cache)
Integer c = 128, d = 128;  c == d;       // false (hai object mới)
c.equals(d);                             // true
```

Autoboxing gọi `Integer.valueOf`. Test với id nhỏ thì qua, lên production id lớn thì hỏng. Cận trên của cache chỉnh được bằng `-XX:AutoBoxCacheMax`, càng không nên dựa vào. Chi tiết: [autoboxing và Integer cache](/interview/java-core/java-wrapper-autoboxing-integer-cache/).

## 4. Khi nào đáng tự viết?

- **Đáng**: hàng triệu object lặp lại state (mã tiền tệ, mã trạng thái, ô trên bản đồ, token khi parse), heap dump cho thấy chúng chiếm phần lớn bộ nhớ.
- **Không đáng**: vài nghìn object, hoặc state không immutable. Cache thêm độ phức tạp, phải thread-safe, và cache không giới hạn sẽ thành **memory leak**.

## Câu hỏi nối tiếp

- **Flyweight khác Singleton?** Singleton là một instance cho cả class; flyweight là một instance **cho mỗi giá trị**, do factory quản lý.
- **Đo thế nào trước khi làm?** `jmap -histo` hoặc heap dump (Eclipse MAT) xem class nào nhiều instance trùng nhất.
- **`new Integer(5)` thì sao?** Luôn tạo object mới, bỏ qua cache; constructor này đã deprecated để xoá, dùng `valueOf`.
- **Bẫy:** "`Double.valueOf` cũng cache." Không: `Float`/`Double` không có cache, `valueOf` luôn tạo object mới.
