---
title: "Spring có những bean scope nào? Bean singleton có thread-safe không?"
level: mid
access: pro
order: 190
subtopic: ioc-beans
tags: [bean-scope, singleton, thread-safety]
posts: [ioc-va-dependency-injection]
related: [spring-bean-lifecycle-beanpostprocessor, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "Một `@Service` singleton giữ `private User currentUser` gán ở đầu mỗi request. Chuyện gì xảy ra khi có nhiều request cùng lúc?"
  options:
    - "Không sao: Spring tạo một instance riêng cho mỗi request"
    - "Các request ghi đè field của nhau: một instance dùng chung, nên có race condition"
    - "Spring tự đồng bộ hoá mọi method của bean singleton nên chỉ chậm hơn"
    - "Lỗi lúc khởi động vì bean singleton không được có field"
  answer: 1
  why: "Singleton là một instance dùng chung cho mọi thread; Spring không tự khoá gì. State của request phải đi qua tham số hoặc biến cục bộ."
  wrong:
    - "Mỗi request một instance chỉ có khi bean khai báo scope `request`. Mặc định là singleton, một object cho mọi request."
    - "Spring không thêm `synchronized` hay lock nào vào bean. Các thread chạy cùng lúc trên cùng một object."
    - "Singleton vẫn có field bình thường, ví dụ dependency được inject. Chỉ field đổi theo từng request mới nguy hiểm."
---

## Trả lời ngắn

Scope mặc định là singleton: một object cho cả container. Nhiều request dùng chung object đó, nên đừng giữ dữ liệu của request trong field.

```mermaid
flowchart TD
  A["Request A"] --> S["OrderService singleton<br/>một instance"]
  B["Request B"] --> S
  S -->|"field giữ state request"| X["Race condition"]
  S -->|"stateless, biến cục bộ"| Y["An toàn"]
```

**3 ý phải nói:**

1. Singleton là một object, không tự thread-safe.
2. Dữ liệu request đi qua tham số.
3. Prototype trong singleton: dùng `ObjectProvider`.

## 1. Field trong singleton bị request khác ghi đè

User 1 bấm tải báo cáo và nhận về báo cáo của user 2. Lỗi này chỉ hiện khi hai request chạy cùng lúc:

```java
@Service class ReportService {
    private Long currentUserId;          // BUG: mọi thread dùng chung
    void generate(Long userId) {
        this.currentUserId = userId;     // thread khác ghi đè ngay đây
    }
}
```

Thread A gán 1, thread B gán 2, rồi A đọc lại field và thấy 2. Spring không thêm khoá nào cho bean. Hãy bỏ field và truyền `userId` qua tham số, vì tham số thuộc riêng từng thread.

Field chứa dependency được inject thì an toàn, do không đổi sau khi khởi động. Cần bộ đếm hay map dùng chung thì chọn `AtomicLong`, `ConcurrentHashMap`.

## 2. Các scope và số object được tạo

| Scope | Số object |
|---|---|
| `singleton` (mặc định) | Một cho cả container |
| `prototype` | Mỗi lần lấy tạo mới |
| `request` / `session` | Một cho mỗi request / session |

## 3. Prototype inject vào singleton chỉ được tạo một lần

Spring inject đúng một lần, lúc tạo singleton, nên singleton giữ mãi một object prototype. Muốn mỗi lần có object mới thì inject `ObjectProvider<T>` và gọi `getObject()`.

## Câu hỏi nối tiếp

- **`ThreadLocal` trong singleton được không?** Được, nhưng phải `remove()` vì thread được tái sử dụng.
- **Class nào của JDK hay gây lỗi này?** `SimpleDateFormat` làm field; thay bằng `DateTimeFormatter`.
- **Bẫy:** Đánh đồng với Singleton pattern. Spring giữ một object cho mỗi bean trong một container; khai báo hai `@Bean` cùng class thì có hai object.
