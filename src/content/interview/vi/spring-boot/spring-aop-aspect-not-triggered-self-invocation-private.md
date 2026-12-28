---
title: "Vì sao aspect (hay @Transactional) không chạy khi gọi method trong cùng class hoặc method private?"
level: mid
access: pro
order: 450
subtopic: aop-proxy
tags: [aop, proxy, self-invocation]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-jdk-dynamic-proxy-vs-cglib, spring-aop-custom-annotation-logging-aspect]
quiz:
  question: "`OrderService.placeOrder()` gọi `this.sendEmail()`; `sendEmail()` là public và gắn `@LogTime`. Controller gọi `placeOrder()`. Advice của `sendEmail()` có chạy không?"
  options:
    - "Không: `this.sendEmail()` gọi thẳng object thật, không qua proxy"
    - "Có: method public nào cũng được bọc"
    - "Có, nhưng chỉ ở lần gọi đầu tiên"
    - "Không: vì `placeOrder()` không gắn `@LogTime`"
  answer: 0
  why: "Controller giữ proxy, nên `placeOrder()` đi qua proxy. Bên trong object thật, `this` là chính object đó chứ không phải proxy, nên lời gọi `this.sendEmail()` bỏ qua mọi advice."
  wrong:
    - "Public là điều kiện cần, nhưng lời gọi còn phải đi qua proxy."
    - "Không có chuyện lần đầu hay lần sau: lời gọi qua `this` luôn bỏ qua proxy."
    - "Annotation trên `placeOrder()` không quyết định advice của `sendEmail()`; đường gọi mới quyết định."
---

## Trả lời ngắn

Spring AOP chạy qua proxy bọc ngoài bean. Gọi `this.method()` đi thẳng vào object thật nên advice không chạy.

| Lời gọi | Advice chạy? |
|---|---|
| Bean khác gọi method public | Có |
| `this.method()` trong cùng class | Không |
| Method `private` hoặc `final` | Không |

**3 ý phải nói:**

1. Advice nằm ở proxy, không nằm trong object.
2. `this.` bỏ qua proxy.
3. Sửa: tách method sang bean khác.

## 1. `this.sendEmail()` không đi qua proxy

Email vẫn được gửi sau mỗi đơn hàng, nhưng log không có thời gian chạy của `sendEmail()` dù method này gắn `@LogTime`:

```java
@Service
class OrderService {
    public void placeOrder() {
        this.sendEmail();        // không qua proxy
    }

    @LogTime
    public void sendEmail() { }
}
```

Controller giữ proxy, nên `placeOrder()` đi qua proxy rồi mới vào object thật. Từ đây `this` là object thật và `sendEmail()` được gọi trực tiếp. `@Transactional`, `@Async`, `@Cacheable`, `@PreAuthorize` cũng gặp đúng lỗi này.

## 2. Tách method sang bean khác để có proxy

Nên chuyển `sendEmail()` sang `EmailService`: lời gọi giữa hai bean luôn qua proxy. Chưa tách được thì cho bean tự inject chính nó, kèm `@Lazy` vì Spring Boot mặc định cấm phụ thuộc vòng. `AopContext.currentProxy()` cũng chạy, nhưng tài liệu Spring khuyên tránh.

## 3. CGLIB không override được `private` và `final`

Proxy CGLIB là class con sinh lúc chạy, chèn advice bằng cách override method. Java không cho override method `private` hay `final`, nên annotation ở đó không có tác dụng.

## Câu hỏi nối tiếp

- **Phát hiện bằng cách nào?** Viết integration test gọi qua bean thật và kiểm hiệu ứng: có log, có rollback.
- **Class `final` thì sao?** CGLIB không tạo được class con nên không proxy được.
- **Bẫy:** Thấy `@Transactional` rồi yên tâm là có transaction. Nếu method được gọi qua `this.`, dữ liệu ghi dở không được rollback và không có lỗi nào báo.
