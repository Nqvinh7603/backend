---
title: "Reflection là gì, framework dùng nó làm gì và nhược điểm của nó là gì?"
level: mid
access: pro_only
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
  wrong:
    - "`setAccessible(false)` bật lại kiểm tra quyền truy cập: không nhanh hơn, còn có thể làm `invoke` method `private` thất bại."
    - "Như vậy mỗi request lại thêm một lần tìm class theo tên, tốn hơn chứ không bớt."
    - "Sau khi JIT warm-up, `invoke` chỉ chậm hơn gọi thẳng vài lần; phần đắt là lookup, mà lookup thì cache được."
---

## Trả lời ngắn

**Reflection** cho code **xem và điều khiển class lúc đang chạy**: tạo object, gọi method, sửa cả field `private`. Đổi lại: chậm hơn, mất kiểm tra kiểu.

```mermaid
flowchart TD
  C["Class.forName('...OrderService')"] --> L["getMethod, getDeclaredField"]
  L -->|"lookup tốn kém"| K["cache Method, Field"]
  L --> S["setAccessible(true)<br/>vượt private"]
  S --> I["invoke, newInstance, set"]
  I --> F["Spring, Hibernate, Jackson, JUnit"]
```

**3 ý phải nói:**

1. Spring, Hibernate, Jackson, JUnit đều dựa vào nó.
2. Phần tốn nhất là tìm method; tìm một lần rồi lưu lại.
3. Code nghiệp vụ không nên dùng.

## 1. Reflection làm được gì?

Giống thợ sửa xe mở nắp capo xem bên trong, chạm cả những thứ chủ xe không thấy.

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
m.invoke(svc, order);
Field f = c.getDeclaredField("repo");
f.setAccessible(true); // vượt qua private
```

## 2. Nhược điểm là gì?

| Nhược điểm | Biểu hiện |
|---|---|
| Chậm | tìm method mỗi lần gọi tốn kém; cache lại |
| Mất an toàn kiểu | đổi tên method thì lỗi lúc chạy, IDE không báo |
| Khó build native | GraalVM phải khai báo trước |

## 3. Khi nào không nên dùng?

- Trong code nghiệp vụ và đoạn chạy nhiều.
- Khi interface, lambda hay generics đã giải được bài toán.

Xu hướng mới: sinh code lúc build thay cho reflection (Spring AOT, Quarkus).

## Câu hỏi nối tiếp

- **Spring biết inject vào constructor nào?** Dùng reflection đọc constructor và kiểu tham số.
- **`getMethods()` khác `getDeclaredMethods()`?** Cái đầu lấy method public kể cả kế thừa; cái sau lấy mọi method nhưng chỉ của class đó.
- **Bẫy:** "Reflection luôn chậm gấp 100 lần." Đã cache và JVM tối ưu xong thì chỉ chậm hơn gọi thẳng vài lần.
