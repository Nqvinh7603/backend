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

Spring AOP chạy qua một **proxy** bọc ngoài bean. Gọi `this.method()` trong cùng class đi thẳng vào object thật, bỏ qua proxy, nên advice không chạy. Method `private` và `final` cũng không được bọc.

| Lời gọi | Advice chạy? |
|---|---|
| Bean khác gọi method public | Có |
| `this.method()` trong cùng class | Không |
| Method `private` hoặc `final` | Không |

**3 ý phải nói:**

1. Advice nằm ở proxy, không nằm trong object.
2. `this.` bỏ qua proxy.
3. Sửa: tách method sang bean khác.

## 1. Lỗi trông thế nào?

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

`@Transactional`, `@Async`, `@Cacheable`, `@PreAuthorize` đều dựa trên proxy nên dính cùng lỗi này.

## 2. Sửa thế nào?

- **Tách sang bean khác** (tốt nhất): `emailService.sendEmail()` đi qua proxy.
- **Tự inject chính mình** rồi gọi qua tham chiếu đó thay cho `this`.
- `AopContext.currentProxy()`: docs Spring khuyên tránh.

## 3. Sao `private` và `final` không được?

CGLIB proxy là một class con sinh lúc chạy. Class con không override được method `private` hay `final`, nên không chèn advice vào được.

## Câu hỏi nối tiếp

- **Phát hiện bằng cách nào?** Viết integration test gọi qua bean thật và kiểm hiệu ứng: có log, có rollback.
- **Class `final` thì sao?** CGLIB không tạo được class con nên không proxy được.
- **Bẫy:** "Gắn `@Transactional` là chắc chắn có transaction." Gọi nội bộ qua `this.` thì annotation bị bỏ qua, không có lỗi nào báo.
