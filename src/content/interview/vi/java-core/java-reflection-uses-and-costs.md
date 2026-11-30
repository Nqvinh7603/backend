---
title: "Reflection là gì, framework dùng nó làm gì và nhược điểm của nó là gì?"
level: mid
access: pro
order: 910
subtopic: reflection-annotations
tags: [reflection, framework]
posts: [reflection-annotation-va-annotation-processor]
related: [java-annotations-retention-and-processing, spring-jdk-dynamic-proxy-vs-cglib]
---

## Trả lời ngắn

**Reflection** (`java.lang.reflect`) cho code **đọc cấu trúc class lúc runtime** (field, method, constructor, annotation) và **thao tác với chúng**: tạo instance, gọi method, ghi field kể cả `private`. Spring, Hibernate, Jackson, JUnit đều dựa vào nó. Nhược điểm: **chậm hơn gọi trực tiếp, mất kiểm tra lúc biên dịch, phá đóng gói, khó cho native image**.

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

## Tóm tắt

- Reflection = đọc và thao tác class lúc runtime.
- Nền móng của Spring, Hibernate, Jackson, JUnit.
- Chi phí chính là lookup: cache lại.
- Xu hướng: chuyển sang sinh code lúc build để giảm reflection.

## Câu hỏi nối tiếp

- **Spring biết inject vào constructor nào?** Reflection đọc constructor và tham số, kết hợp kiểu hoặc cờ `-parameters` để resolve bean.
- **`getMethods()` khác `getDeclaredMethods()`?** `getMethods()` trả method public kể cả kế thừa; `getDeclaredMethods()` trả mọi visibility nhưng chỉ của class đó.
- **Bẫy:** "Reflection luôn chậm gấp 100 lần." Chi phí chính là lookup; đã cache và JIT tối ưu thì khác biệt nhỏ hơn nhiều.
