---
title: "Component scan hoạt động thế nào? Vì sao có @Service mà Spring vẫn báo không tìm thấy bean?"
level: junior
access: free
order: 130
subtopic: ioc-beans
tags: [component-scan, bean, spring-boot]
posts: [spring-boot-auto-configuration-va-vong-doi, ioc-va-dependency-injection]
related: [springbootapplication-and-starters, spring-component-vs-bean-annotation, custom-spring-boot-starter-auto-configuration]
quiz:
  question: "Class chính ở `com.shop.app`, còn `PaymentService` có `@Service` ở `com.shop.payment`. Khởi động báo không tìm thấy bean. Vì sao?"
  options:
    - "`@Service` không được scan, chỉ `@Component` mới được"
    - "Thiếu `@Autowired` trên class `PaymentService`"
    - "Scan chỉ quét từ `com.shop.app` trở xuống, `com.shop.payment` nằm ngoài"
    - "Bean ở package khác phải được khai báo trong `application.yml`"
  answer: 2
  why: "Spring Boot scan từ package của class `@SpringBootApplication` trở xuống. `@Service` là một `@Component` nên vẫn được scan nếu nằm trong phạm vi; sửa bằng cách dời class chính lên `com.shop`."
  wrong:
    - "`@Service` bản thân đã mang `@Component`, nên được scan y như nhau nếu nằm trong phạm vi."
    - "`@Autowired` đánh dấu chỗ cần inject, không đăng ký class thành bean. Việc đó là của `@Service` và scan."
    - "Bean không khai báo trong `application.yml`. Package khác thì dời class chính lên `com.shop` hoặc đặt `scanBasePackages`."
---

## Trả lời ngắn

Component scan tìm các class có `@Component` (gồm `@Service`, `@Repository`) và tạo bean. Boot chỉ quét từ package của class chính trở xuống, nên class nằm ngoài sẽ không thành bean.

```mermaid
flowchart TD
  A["com.shop.Application<br/>@SpringBootApplication"] -->|"quét xuống"| O["com.shop.order"]
  A -->|"quét xuống"| P["com.shop.payment"]
  X["com.common.AuditService"] -->|"ngoài phạm vi"| N["Không tìm thấy bean"]
```

**3 ý phải nói:**

1. Scan tìm class có annotation và tạo bean.
2. Chỉ quét từ package class chính trở xuống.
3. Thư viện dùng chung dùng auto-configuration.

## 1. Boot chỉ quét từ package của class chính trở xuống

App dừng lúc khởi động với dòng `required a bean of type 'com.acme.common.IdGenerator' that could not be found`. Mở `IdGenerator` ra vẫn thấy `@Service`. Khi đó hãy nhìn vào package:

```text
com.acme.shop.ShopApplication      ← @SpringBootApplication
com.acme.shop.order.OrderService   ← được quét
com.acme.common.IdGenerator        ← KHÔNG được quét
```

Class chính ở `com.acme.shop`, nên Spring chỉ tìm trong `com.acme.shop` và các package con. `com.acme.common` nằm ngang hàng, Spring không đọc tới annotation trong đó.

## 2. Dời class chính lên package gốc `com.acme`

Đây là cách nên thử trước. Class chính ở `com.acme` thì cả `shop` lẫn `common` đều được quét, entity và repository của Spring Data cũng được tìm từ đó.

Nếu chỉ cần một hai class bên ngoài, đặt `@Import(IdGenerator.class)` lên một class cấu hình. Khi không dời được class chính, dùng `@SpringBootApplication(scanBasePackages = "com.acme")`.

## 3. Thư viện dùng chung nên có auto-configuration

Nếu thư viện trông vào scan, mọi service dùng nó phải đặt class chính đúng package, và người mới không có cách nào biết điều đó. Với auto-configuration, service chỉ cần thêm dependency là có bean, và vẫn khai báo bean khác để thay được.

## Câu hỏi nối tiếp

- **Thêm `@ComponentScan` cạnh `@SpringBootApplication` có sao không?** Có, nó thay phần scan của Boot nên mất các filter mặc định. Dùng `scanBasePackages`.
- **Quét rộng có hại gì?** Khởi động chậm hơn và có thể tạo ra bean ngoài ý muốn.
- **Bẫy:** Thấy lỗi thiếu bean rồi thêm `@Component` cạnh `@Service` sẽ không đổi được gì, vì `@Service` đã là `@Component`. Kiểm tra package trước.
