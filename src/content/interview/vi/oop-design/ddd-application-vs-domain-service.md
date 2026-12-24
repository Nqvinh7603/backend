---
title: "Application service khác domain service thế nào? Repository interface nên đặt ở đâu?"
level: mid
access: pro_only
order: 820
subtopic: ddd
tags: [ddd, service, repository]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, hexagonal-ports-and-adapters, dependency-inversion-vs-injection]
quiz:
  question: "Quy tắc tính phí chuyển tiền phụ thuộc cả tài khoản gửi lẫn tài khoản nhận. Quy tắc này nên đặt ở đâu?"
  options:
    - "Domain service, vì quy tắc liên quan nhiều aggregate"
    - "Application service, vì nó đã load cả hai tài khoản"
    - "Controller, vì nó nhận request chuyển tiền"
    - "Repository implementation ở tầng infrastructure"
  answer: 0
  why: "Quy tắc nghiệp vụ không thuộc riêng entity nào mà liên nhiều aggregate thì vào domain service. Application service chỉ điều phối (load, gọi domain, lưu), không chứa quy tắc."
  wrong:
    - "Load được dữ liệu không có nghĩa là giữ quy tắc: application service chỉ điều phối load, gọi domain, lưu."
    - "Controller chỉ lo HTTP. Quy tắc đặt ở đó thì job hay consumer khác không dùng lại được."
    - "Repository chỉ lo đọc ghi dữ liệu. Quy tắc tính phí là nghiệp vụ, không thuộc tầng hạ tầng."
---

## Trả lời ngắn

**Application service điều phối một use case** (load, gọi domain, lưu, transaction), mỏng, không chứa quy tắc. **Domain service chứa quy tắc nghiệp vụ** không thuộc riêng entity nào.

```mermaid
flowchart TD
  C["Controller"] --> A["Application service<br/>transaction, phân quyền"]
  A -->|"load, save"| R["Repository interface<br/>ở tầng domain"]
  A --> D["Domain service<br/>quy tắc liên aggregate"]
  D --> E["Aggregate"]
```

**3 ý phải nói:**

1. Application service điều phối, không có quy tắc.
2. Quy tắc liên nhiều aggregate vào domain service.
3. Repository interface đặt ở domain.

## 1. Hai loại service trông thế nào?

Giống nhà hàng: **quản lý** (application service) nhận order, gọi bếp, thu tiền; **đầu bếp** (domain service) biết công thức.

```java
public Money feeFor(Account from, Account to, Money amount) {      // domain: quy tắc thuần
    return from.bank().equals(to.bank()) ? Money.zero(amount.currency()) : amount.percent(0.1);
}
@Transactional public void transfer(TransferCmd c) {                 // application: điều phối
    var from = accounts.get(c.from()); var to = accounts.get(c.to());
    from.withdraw(c.amount().plus(policy.feeFor(from, to, c.amount()))); to.deposit(c.amount());
}
```

## 2. Dấu hiệu đặt sai chỗ?

- **Application service đầy `if` nghiệp vụ**: entity chỉ còn getter/setter (anemic model).
- **Domain service gọi repository hay HTTP**: lẫn hạ tầng vào domain.
- Ưu tiên đặt logic vào **entity, value object trước**; domain service khi không có chỗ tự nhiên.

## 3. Vì sao repository interface ở domain?

- Domain nói "tôi cần lưu, tìm `Order`" bằng ngôn ngữ của nó; tầng hạ tầng (JPA) hiện thực.
- Đổi cách lưu không chạm domain; test dùng bản giả trong bộ nhớ.
- **Mỗi aggregate root một repository**, entity con thì không.

## Câu hỏi nối tiếp

- **Repository trả DTO cho màn hình được không?** Nên trả aggregate; truy vấn đọc phức tạp đi đường riêng.
- **CRUD đơn giản có cần tách vậy không?** Không, viết thẳng trong service là đủ.
- **Bẫy:** "Mọi logic để ở `@Service` là đúng DDD." DDD đặt hành vi vào domain model.
