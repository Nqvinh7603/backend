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

Member `static` thuộc về class, chỉ có một bản. Member instance thì mỗi object giữ một bản. Method static không có `this`.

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

## 1. Static mutable state gây rò dữ liệu giữa user

Service cất user hiện tại vào một field static. Request của khách A ghi A vào đó, request của khách B tới ngay sau ghi đè thành B, rồi code của A đọc lại và nhận về B. Cả hai thread đang dùng chung đúng một biến.

`static Map` chứa giỏ hàng cũng hỏng theo vài kiểu. Hai request cùng ghi vào một `HashMap` có thể làm mất dữ liệu. Chạy hai pod thì mỗi pod có map riêng, giỏ hàng lúc thấy lúc không. Khi test, dữ liệu của test trước còn nguyên lúc test sau chạy, nên đổi thứ tự chạy là test có thể fail.

Bean là singleton cũng không giúp gì, vì Spring không lo thread-safety thay bạn.

## 2. Method static không truy cập được field instance

```java
class Counter {
    static int total;   // chung cho mọi object
    int mine;           // riêng từng object
    static void reset() { total = 0; mine = 0; }   // lỗi compile ở mine: không có this
}
```

Tạo hai `Counter` thì có hai `mine` nhưng vẫn một `total`. `Counter.reset()` gọi được cả khi chưa có object nào, vậy nên compiler không cho nó chạm vào `mine`.

## 3. Thay static mutable state bằng gì

- Dữ liệu của một request: truyền qua tham số, hoặc dùng bean `@RequestScope`.
- Cache trong một server: `ConcurrentHashMap` hoặc Caffeine, để ở field thường của bean.
- Dữ liệu nhiều server cùng đọc: Redis hoặc DB.

## Câu hỏi nối tiếp

- **Method static có override được không?** Không, chỉ bị che: gọi theo kiểu khai báo.
- **`ThreadLocal` static thì sao?** Với thread pool phải `remove()`, nếu không dữ liệu rò sang request sau.
- **Bẫy:** `static final List` vẫn thêm xoá được phần tử, vì `final` chỉ khoá tham chiếu. Cần danh sách cố định thì dùng `List.of`.
