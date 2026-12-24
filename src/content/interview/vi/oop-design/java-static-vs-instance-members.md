---
title: "Static và instance member khác nhau thế nào? Vì sao static mutable state nguy hiểm trong Spring?"
level: junior
access: pro
order: 140
subtopic: oop-basics
tags: [oop, static, spring]
posts: [lap-trinh-huong-doi-tuong]
related: [java-class-object-constructor, singleton-pattern-java-spring]
quiz:
  question: "Một `@Service` giữ `static Map<String, Cart> carts` để lưu giỏ hàng của user. Rủi ro chính là gì?"
  options:
    - "Không sao, vì bean Spring vốn đã là singleton"
    - "Lỗi compile, vì bean Spring không được có field static"
    - "Mỗi request có một bản `carts` riêng nên mất dữ liệu"
    - "Biến toàn cục dùng chung: race condition, rò dữ liệu giữa user"
  answer: 3
  why: "Static mutable state là biến toàn cục mọi thread cùng thấy: race condition, rò dữ liệu giữa user và khó test. Singleton không làm nó an toàn; Spring không lo thread-safety thay bạn."
  wrong:
    - "Singleton không làm state an toàn: nhiều thread cùng đọc ghi một map dùng chung vẫn là race condition."
    - "Java và Spring đều cho phép field static trong bean; code vẫn compile và chạy."
    - "Ngược lại: static chỉ có một bản cho cả JVM, mọi request và mọi user cùng thấy nó."
---

## Trả lời ngắn

Member **`static` thuộc về class** (một bản duy nhất), member **instance thuộc về từng object**. Method static **không có `this`**.

```mermaid
flowchart TD
  C["Class: field static<br/>một bản duy nhất"] --> O1["Object 1:<br/>field instance riêng"]
  C --> O2["Object 2:<br/>field instance riêng"]
  T["Mọi thread, request"] -->|"dùng chung"| C
```

**3 ý phải nói:**

1. Static một bản, instance mỗi object một bản.
2. Static mutable là biến toàn cục nguy hiểm.
3. Static chỉ cho hằng số và hàm thuần.

## 1. Khác nhau thế nào?

Giống bảng tin của lớp (static, cả lớp thấy chung) và vở của từng học sinh (instance, mỗi người một cuốn).

```java
class Counter {
    static int total;   // chung cho mọi object
    int mine;           // riêng từng object
    static void reset() { total = 0; mine = 0; }   // lỗi compile ở mine: không có this
}
```

## 2. Static mutable state hỏng ở đâu trong Spring?

| Vấn đề | Biểu hiện |
|---|---|
| Nhiều thread | nhiều request ghi cùng `static Map` cùng lúc: mất dữ liệu |
| Rò dữ liệu | lưu "user hiện tại" vào biến static: user A thấy dữ liệu user B |
| Test | state sống qua các test, đổi thứ tự chạy là fail |
| Nhiều server | mỗi pod một bản, dữ liệu không khớp nhau |

## 3. Dùng gì thay?

- **Bean có state thread-safe**: `ConcurrentHashMap`, Caffeine.
- **State theo request**: truyền qua tham số, hoặc `@RequestScope`.
- **Dữ liệu dùng chung giữa server**: Redis, DB.

## Câu hỏi nối tiếp

- **Method static có override được không?** Không, chỉ bị che: gọi theo kiểu khai báo.
- **`ThreadLocal` static thì sao?** Với thread pool phải `remove()`, nếu không rò sang request sau.
- **Bẫy:** "`static final List` là immutable." `final` chỉ khoá tham chiếu, list vẫn thêm xoá được; dùng `List.of`.
