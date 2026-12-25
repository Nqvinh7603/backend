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

**BeanFactory** là container gốc: giữ định nghĩa bean, tạo bean và inject. **ApplicationContext** kế thừa nó, thêm event, i18n, đọc resource và tự đăng ký `BeanPostProcessor`. App thật luôn dùng `ApplicationContext`.

| | BeanFactory | ApplicationContext |
|---|---|---|
| Tạo singleton | Khi được gọi (lazy) | Lúc khởi động (eager) |
| Event, i18n, resource | Không | Có |
| `BeanPostProcessor` | Đăng ký tay | Tự phát hiện |

**3 ý phải nói:**

1. `ApplicationContext` là `BeanFactory` thêm tính năng.
2. Context tạo singleton ngay lúc khởi động.
3. Lỗi cấu hình lộ sớm, không chờ request.

## 1. Vì sao tạo bean sớm lại tốt?

Giống kiểm tra đủ đồ trước khi mở quán, thay vì khách gọi món mới biết hết nguyên liệu. Thiếu bean hay sai cấu hình thì app **dừng ngay lúc start**, không phải lúc user gọi request đầu tiên.

## 2. Spring Boot dùng cái nào?

`SpringApplication.run()` tạo và trả về một `ApplicationContext`. Với app web, context này khởi động luôn Tomcat nhúng.

```java
ApplicationContext ctx = SpringApplication.run(ShopApplication.class, args);
OrderService service = ctx.getBean(OrderService.class);
```

Trong code nghiệp vụ, đừng gọi `getBean`; hãy inject qua constructor.

## Câu hỏi nối tiếp

- **Vì sao AOP và `@Transactional` cần `ApplicationContext`?** Chúng chạy nhờ `BeanPostProcessor` tạo proxy, thứ context tự đăng ký.
- **Khi nào dùng `BeanFactory` trực tiếp?** Gần như không bao giờ trong app thông thường.
- **Bẫy:** "Đó là hai container riêng." `ApplicationContext` chính là một `BeanFactory`: interface này kế thừa interface kia.
