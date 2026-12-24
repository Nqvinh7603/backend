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

**Component scan** tìm class có `@Component` (`@Service`, `@Repository`…) rồi tạo bean. Boot **quét từ package của class chính trở xuống**; bean "không tìm thấy" thường vì class nằm **ngoài**.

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

## 1. Phạm vi quét mặc định là gì?

Giống điểm danh trong một lớp: chỉ gọi tên học sinh lớp mình, học sinh lớp bên cạnh dù có mặt cũng không được điểm.

```text
com.acme.shop.ShopApplication      ← @SpringBootApplication
com.acme.shop.order.OrderService   ← được quét
com.acme.common.IdGenerator        ← KHÔNG được quét
```

## 2. Sửa thế nào?

Theo thứ tự nên dùng:

- **Dời class chính** lên package gốc (`com.acme`).
- **`@Import(IdGenerator.class)`** khi chỉ cần vài class.
- **`scanBasePackages = "com.acme"`** khi thật sự cần quét rộng.

## 3. Thư viện dùng chung có nên dựa vào scan không?

**Không.** Bắt service đặt đúng package là ràng buộc ngầm. Thư viện nên dùng **auto-configuration**: thêm dependency là chạy, vẫn ghi đè được.

## Câu hỏi nối tiếp

- **Thêm `@ComponentScan` cạnh `@SpringBootApplication` có sao?** Nó thay filter mặc định của Boot; dùng `scanBasePackages`.
- **Quét rộng có hại?** Khởi động chậm, tạo bean ngoài ý muốn.
- **Bẫy:** "Có `@Service` là chắc thành bean." Chỉ khi class nằm trong phạm vi quét.
