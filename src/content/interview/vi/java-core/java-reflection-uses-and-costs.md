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

Reflection cho code xem và điều khiển class lúc đang chạy: tạo object, gọi method, sửa cả field `private`. Đổi lại chậm hơn và mất kiểm tra kiểu.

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
2. Tìm method tốn nhất; tìm một lần rồi lưu.
3. Code nghiệp vụ không nên dùng.

## 1. Spring tạo object và gọi method bằng reflection

Lúc Spring được biên dịch, class của bạn chưa tồn tại, nên nó không thể viết sẵn `new OrderService()`. Nó có tên class dạng chuỗi, rồi từ đó lần ra constructor, method và field:

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
m.invoke(svc, order);
Field f = c.getDeclaredField("repo");
f.setAccessible(true); // vượt qua private
```

Hibernate đổ dữ liệu vào entity, Jackson dựng object từ JSON, JUnit tìm method có `@Test` cũng bằng cách này.

## 2. Cache `Method` để giảm chi phí lookup

Phần đắt là `getMethod`: mỗi lần gọi, JVM lại dò danh sách method, so tên và kiểu tham số. Code chạy trong từng request thì tìm một lần lúc khởi động, cất `Method` vào field `static final` hoặc một map. Khi JIT đã tối ưu xong, `invoke` chỉ còn chậm hơn gọi thẳng vài lần, nên đừng tin con số "chậm gấp 100".

## 3. Reflection làm mất kiểm tra lúc biên dịch

`"place"` chỉ là một chuỗi. Đổi tên method thành `placeOrder`, compiler không báo gì, tới lúc chạy mới ném `NoSuchMethodException`. Build native bằng GraalVM cũng vướng, vì class nào dùng qua reflection phải khai báo trước. Đó là lý do Spring AOT và Quarkus chuyển sang sinh code lúc build.

Trong code nghiệp vụ, interface, lambda hay generics thường giải được bài toán mà compiler vẫn kiểm giúp.

## Câu hỏi nối tiếp

- **Spring biết inject vào constructor nào?** Nó dùng reflection đọc các constructor và kiểu tham số.
- **`getMethods()` khác `getDeclaredMethods()`?** Cái đầu lấy method public, kể cả kế thừa. Cái sau lấy mọi method, nhưng chỉ của class đó.
- **Bẫy:** `setAccessible(true)` không mở được mọi thứ. Từ Java 17, đụng vào field `private` của `String` là ném `InaccessibleObjectException`, trừ khi chạy với `--add-opens`.
