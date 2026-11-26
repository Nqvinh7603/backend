---
title: "Reflection là gì, framework dùng nó làm gì và nhược điểm của nó là gì?"
level: mid
access: pro
order: 1100
tags: [reflection, framework]
posts: [reflection-annotation-va-annotation-processor]
related: [java-annotations-retention-and-processing, spring-jdk-dynamic-proxy-vs-cglib]
---

## Trả lời ngắn

Reflection là API (`java.lang.reflect`) cho phép code đọc cấu trúc class lúc runtime (field, method, constructor, annotation, generic signature) và thao tác với chúng: tạo instance, gọi method, đọc/ghi field kể cả `private`. Spring dùng nó để quét `@Component`, inject dependency và tạo proxy; Hibernate để đọc/ghi field entity; Jackson để map JSON; JUnit để tìm `@Test`. Nhược điểm: chậm hơn gọi trực tiếp, mất kiểm tra lúc biên dịch, phá đóng gói, và gây khó cho GraalVM native image.

## Giải thích sâu

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
Object result = m.invoke(svc, order);              // lỗi bị bọc trong InvocationTargetException

Field f = c.getDeclaredField("repo");
f.setAccessible(true);                             // vượt private
f.set(svc, mockRepo);
```

### Nhược điểm và cách giảm
- Hiệu năng: lookup (`getMethod`) tốn kém, nên cache `Method`/`Field`; `invoke` sau khi JIT warm-up chỉ chậm hơn vài lần. Từ Java 18, core reflection được cài lại bằng method handle. `MethodHandle`/`LambdaMetafactory` cho tốc độ gần gọi trực tiếp.
- An toàn kiểu: đổi tên method → lỗi runtime `NoSuchMethodException`, IDE refactor không thấy.
- Đóng gói: từ Java 17, `setAccessible(true)` vào package của JDK không được `opens` (ví dụ field `value` của `String`) ném `InaccessibleObjectException`; module của bạn cũng phải `opens` package cho framework.
- Native image và startup: GraalVM cần khai báo reflection trước (reflect-config); đây là lý do Micronaut, Quarkus, Spring AOT chuyển sang sinh code lúc build.

### Khi nào không nên dùng
Trong code nghiệp vụ, hot path, hoặc khi interface, lambda, generics đã giải quyết được. Reflection hợp cho framework, thư viện, công cụ test.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Spring biết inject vào constructor nào bằng cách nào?" → reflection đọc constructor và tham số, kết hợp `-parameters` hoặc kiểu để resolve bean.
- Ghi điểm: nhắc xu hướng build-time (annotation processor, Spring AOT) để giảm reflection, cải thiện startup.
- `getMethods()` trả public kể cả kế thừa; `getDeclaredMethods()` trả mọi visibility nhưng chỉ của class đó.
- **Hiểu lầm thường gặp:** reflection lúc nào cũng chậm gấp 100 lần. Chi phí chính là lookup; khi đã cache và JIT tối ưu, khác biệt nhỏ hơn nhiều.
