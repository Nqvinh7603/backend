---
title: "BeanFactory và ApplicationContext khác nhau thế nào?"
level: junior
access: pro
order: 140
subtopic: ioc-beans
tags: [ioc-container, applicationcontext, beanfactory]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "Một `@Service` singleton cần một bean chưa ai khai báo. Với `ApplicationContext` mặc định, lỗi lộ ra lúc nào?"
  options:
    - "Ngay lúc app khởi động"
    - "Khi request đầu tiên gọi vào service đó"
    - "Khi gọi `getBean()` lần đầu"
    - "Không lỗi, field đó nhận `null`"
  answer: 0
  why: "`ApplicationContext` tạo mọi singleton ngay lúc khởi động, nên thiếu dependency là app dừng luôn với `NoSuchBeanDefinitionException`. Lỗi cấu hình lộ sớm, không chờ tới request."
  wrong:
    - "Đó là kiểu lazy của `BeanFactory` thuần hoặc bean `@Lazy`. Context mặc định tạo singleton sớm."
    - "Context không chờ `getBean()`: singleton đã được tạo trong lúc khởi động."
    - "Dependency bắt buộc mà thiếu thì Spring ném exception, không inject `null`."
---

## Trả lời ngắn

`BeanFactory` là container gốc, tạo bean và inject. `ApplicationContext` kế thừa nó, thêm event, i18n, đọc resource. App thật dùng `ApplicationContext`.

| | BeanFactory | ApplicationContext |
|---|---|---|
| Tạo singleton | Khi được gọi (lazy) | Lúc khởi động (eager) |
| Event, i18n, resource | Không | Có |
| `BeanPostProcessor` | Đăng ký tay | Tự phát hiện |

**3 ý phải nói:**

1. `ApplicationContext` là `BeanFactory` thêm tính năng.
2. Context tạo singleton ngay lúc khởi động.
3. Lỗi cấu hình lộ sớm, không chờ request.

## 1. `required a bean of type 'PaymentClient' that could not be found`

Dòng log này hiện ra khi `OrderService` cần `PaymentClient` mà chưa ai khai báo. App tắt luôn, chưa nhận request nào. `ApplicationContext` tạo hết singleton lúc khởi động nên thiếu một bean là biết ngay, và bản lỗi bị chặn từ lúc deploy.

`BeanFactory` thuần chỉ tạo bean khi có người hỏi tới. Cùng lỗi đó sẽ nằm im tới lần đầu gọi `getBean(OrderService.class)`. Bean gắn `@Lazy` trong context cũng giấu lỗi kiểu này, nên đừng gắn chỉ để app lên nhanh hơn.

## 2. `SpringApplication.run()` trả về một context

```java
ApplicationContext ctx = SpringApplication.run(ShopApplication.class, args);
OrderService service = ctx.getBean(OrderService.class);
```

Với app web, context này khởi động luôn Tomcat nhúng. Hai dòng trên hợp để thử nhanh trong `main`. Trong code nghiệp vụ thì nhận `OrderService` qua constructor; gọi `getBean` khắp nơi làm class dính vào Spring và khó viết unit test.

## Câu hỏi nối tiếp

- **Vì sao AOP và `@Transactional` cần `ApplicationContext`?** Chúng chạy nhờ `BeanPostProcessor` tạo proxy, thứ context tự đăng ký.
- **Khi nào dùng `BeanFactory` trực tiếp?** Gần như không bao giờ trong app thông thường.
- **Bẫy:** Tả chúng như hai container đứng riêng là sai quan hệ. Interface `ApplicationContext` kế thừa `BeanFactory`, nên context nào cũng dùng được như một `BeanFactory`.
