---
title: "Reflection là gì, framework dùng nó làm gì và nhược điểm của nó là gì?"
level: mid
access: pro
order: 910
subtopic: reflection-annotations
tags: [reflection, framework]
posts: [reflection-annotation-va-annotation-processor]
related: [java-annotations-retention-and-processing, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "Mỗi request, code gọi `getDeclaredMethod(...)` rồi `invoke`. Cách giảm chi phí chính?"
  options:
    - "Cache `Method` một lần, vì phần đắt là lookup"
    - "Gọi `setAccessible(false)` trước mỗi lần `invoke`"
    - "Gọi `Class.forName` mỗi lần thay vì giữ `Class`"
    - "Không giảm được: `invoke` luôn chậm hàng nghìn lần"
  answer: 0
  why: "Chi phí chính của reflection là lookup; cache `Method`/`Field` một lần rồi dùng lại. Sau JIT warm-up, `invoke` chỉ chậm hơn gọi thẳng vài lần, không phải hàng nghìn."
---

## Trả lời ngắn

**Reflection** cho code **đọc cấu trúc class lúc runtime** và **thao tác với nó**: tạo instance, gọi method, ghi field kể cả `private`. Đổi lại: **chậm hơn, mất kiểm tra lúc biên dịch, phá đóng gói, khó cho native image**.

```mermaid
flowchart TD
  C["Class.forName('...OrderService')"] --> L["getMethod, getDeclaredField"]
  L -->|"lookup tốn kém"| K["cache Method, Field"]
  L --> S["setAccessible(true)<br/>vượt private"]
  S --> I["invoke, newInstance, set"]
  I --> F["Spring, Hibernate, Jackson, JUnit"]
```

**3 ý phải nói:**

1. Reflection **đọc và thao tác class lúc runtime**; là nền của **Spring** (inject, proxy), **Hibernate**, **Jackson**, **JUnit**.
2. Chi phí chính là **lookup**: cache `Method`/`Field` hoặc dùng `MethodHandle`; sau JIT warm-up `invoke` chỉ chậm hơn gọi thẳng vài lần.
3. Mất **kiểm tra lúc biên dịch**, phá đóng gói (Java 17+ cần `opens`), khó cho **native image**: xu hướng là **sinh code lúc build** (Spring AOT, Quarkus, Micronaut).

## 1. Reflection làm được gì?

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
Object result = m.invoke(svc, order);   // lỗi bị bọc trong InvocationTargetException

Field f = c.getDeclaredField("repo");
f.setAccessible(true);                  // vượt private
f.set(svc, mockRepo);
```

## 2. Framework dùng nó vào việc gì?

- **Spring**: quét `@Component`, inject dependency, tạo proxy.
- **Hibernate**: đọc/ghi field entity.
- **Jackson**: map JSON vào object.
- **JUnit**: tìm method `@Test`.

## 3. Nhược điểm và cách giảm?

| Nhược điểm | Biểu hiện | Cách giảm |
|---|---|---|
| Hiệu năng | lookup (`getMethod`) tốn kém | cache `Method`/`Field`; `MethodHandle`/`LambdaMetafactory` gần tốc độ gọi trực tiếp |
| An toàn kiểu | đổi tên method → `NoSuchMethodException` lúc chạy, IDE refactor không thấy | chỉ dùng trong framework/thư viện |
| Đóng gói | Java 17+: `setAccessible` vào package JDK không `opens` ném `InaccessibleObjectException` | module phải `opens` package cho framework |
| Native image, startup | GraalVM cần khai báo reflection trước (reflect-config) | sinh code lúc build: Micronaut, Quarkus, Spring AOT |

Sau khi JIT warm-up, `invoke` chỉ chậm hơn gọi thẳng vài lần. Từ Java 18, core reflection được cài lại bằng method handle.

## 4. Khi nào không nên dùng?

Trong **code nghiệp vụ**, **hot path**, hoặc khi interface, lambda, generics đã giải được bài toán. Reflection hợp cho framework, thư viện, công cụ test.

## Câu hỏi nối tiếp

- **Spring biết inject vào constructor nào?** Reflection đọc constructor và tham số, kết hợp kiểu hoặc cờ `-parameters` để resolve bean.
- **`getMethods()` khác `getDeclaredMethods()`?** `getMethods()` trả method public kể cả kế thừa; `getDeclaredMethods()` trả mọi visibility nhưng chỉ của class đó.
- **Bẫy:** "Reflection luôn chậm gấp 100 lần." Chi phí chính là lookup; đã cache và JIT tối ưu thì khác biệt nhỏ hơn nhiều.
