---
title: "Static và instance member khác nhau thế nào? Vì sao static mutable state nguy hiểm trong Spring?"
level: junior
access: free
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
---

## Trả lời ngắn

Member **`static` thuộc về class** (một bản mỗi classloader), member **instance thuộc về từng object**. Method static **không có `this`**; `main` là static vì JVM gọi nó **trước khi có object nào**.

```mermaid
flowchart TD
  C["Class: field static<br/>một bản duy nhất"] --> O1["Object 1:<br/>field instance riêng"]
  C --> O2["Object 2:<br/>field instance riêng"]
  T["Mọi thread, request"] -->|"dùng chung"| C
```

**3 ý phải nói:**

1. **Static thuộc class**, **instance thuộc từng object**; method static **không có `this`** nên không gọi thẳng member instance.
2. `main` là static vì JVM gọi nó **trước khi có object nào**.
3. **Static mutable state** = biến toàn cục: **race condition, rò dữ liệu giữa user, khó test**; static chỉ cho hằng bất biến và hàm thuần.

## 1. Khác nhau trong code thế nào?

```java
class Counter {
    static int total;            // chung cho mọi object
    int mine;                    // riêng từng object
    static void reset() {
        total = 0;
        mine = 0;                // lỗi compile: không có this
        new Counter().mine = 0;  // phải qua một object
    }
}
```

## 2. Static mutable state hỏng ở đâu trong Spring?

| Vấn đề | Biểu hiện |
|---|---|
| Concurrency | Tomcat xử lý request trên nhiều thread; `static Map cache = new HashMap<>()` ghi đồng thời gây mất dữ liệu, vòng lặp vô hạn (HashMap Java 7) |
| Rò dữ liệu | lưu "user hiện tại" vào biến static: user A thấy dữ liệu user B |
| Test | state sống qua các test; đổi thứ tự chạy là fail; không mock được |
| Vòng đời | Spring không quản lý (không `@PreDestroy`, không theo profile); nhiều classloader (hot reload) tạo nhiều bản |

## 3. Dùng gì thay?

- **Bean singleton có state thread-safe**: `ConcurrentHashMap`, Caffeine.
- **State theo request**: `@RequestScope`, hoặc truyền qua tham số method.
- **Lưu ngoài**: Redis, DB.
- **Static chỉ cho**: hằng số `static final` bất biến và hàm thuần không state (utility).

## 4. Method static có override được không?

Không, chỉ bị **hide** (che): gọi theo **kiểu khai báo**, không theo kiểu runtime.

## Câu hỏi nối tiếp

- **`ThreadLocal` static thì sao?** Cũng là state ẩn; với thread pool phải `remove()`, nếu không rò sang request sau.
- **Mỗi instance service một bản static có sao không?** Có: scale ngang thì mỗi pod một bản, state không nhất quán.
- **Static field nằm ở đâu, sống bao lâu?** Trong HotSpot hiện nay nằm cùng object `Class` trên heap (metadata của class ở Metaspace). Nó sống tới khi **classloader** bị thu hồi, không phải "mãi mãi": redeploy trên app server mà còn tham chiếu giữ classloader cũ là leak.
- **Static block chạy khi nào?** Một lần, lúc class được khởi tạo (lần đầu dùng), theo thứ tự khai báo. Đừng mở kết nối DB hay gọi mạng trong đó: lỗi thành `ExceptionInInitializerError` và class hỏng vĩnh viễn trong JVM đó.
- **Bẫy:** "`static final List` là bất biến." `final` chỉ cố định tham chiếu, list vẫn thêm/xoá được; dùng `List.of`.
