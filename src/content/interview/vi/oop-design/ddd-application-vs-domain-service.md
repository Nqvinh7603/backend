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

Application service điều phối một use case: load, gọi domain, lưu, giữ transaction. Domain service chứa quy tắc nghiệp vụ không thuộc riêng entity nào.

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

## 1. `feeFor` tính phí, `transfer` điều phối

Chuyển 1.000.000 đồng sang ngân hàng khác, phí 0,1% là 1.000 đồng. Tài khoản gửi bị trừ 1.001.000, tài khoản nhận được đủ 1.000.000.

```java
public Money feeFor(Account from, Account to, Money amount) {      // domain: quy tắc thuần
    return from.bank().equals(to.bank()) ? Money.zero(amount.currency()) : amount.percent(0.1);
}
@Transactional public void transfer(TransferCmd c) {                 // application: điều phối
    var from = accounts.get(c.from()); var to = accounts.get(c.to());
    from.withdraw(c.amount().plus(policy.feeFor(from, to, c.amount()))); to.deposit(c.amount());
}
```

Phí phụ thuộc ngân hàng của cả hai bên nên không thuộc riêng `Account` nào. Nó thành domain service, chỉ nhận object rồi tính, test không cần DB. `transfer` là application service: mở transaction, load hai tài khoản, gọi domain. Với JPA, thay đổi được ghi xuống khi commit.

## 2. Dấu hiệu quy tắc nghiệp vụ nằm sai tầng

Application service có nhiều `if` về số dư và hạn mức thì entity thường chỉ còn getter, setter (anemic model). Việc kiểm tra số dư nên nằm ngay trong `Account.withdraw`.

Ngược lại, domain service tự gọi HTTP hay đọc DB là đã kéo hạ tầng vào domain. Để application service load sẵn rồi truyền vào. Quy tắc mới thì thử đặt vào entity hoặc value object trước.

## 3. Repository interface ở domain, bản JPA ở hạ tầng

Domain khai `OrderRepository` với đúng những gì nó cần, như lưu và tìm `Order`. Tầng hạ tầng implement bằng JPA. Đổi cách lưu thì domain không phải sửa, còn test dùng một bản giả trong bộ nhớ.

Mỗi aggregate root có một repository. `OrderLine` không có repository riêng, vì muốn sửa nó phải đi qua `Order`.

## Câu hỏi nối tiếp

- **Repository trả DTO cho màn hình được không?** Nên trả aggregate; truy vấn đọc phức tạp đi đường riêng.
- **CRUD đơn giản có cần tách vậy không?** Không, viết thẳng trong service là đủ.
- **Bẫy:** Annotation `@Service` không cho biết class thuộc loại nào. Dồn hết quy tắc vào đó thì domain model rỗng.
