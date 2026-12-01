---
title: "Application service khác domain service thế nào? Repository interface nên đặt ở đâu?"
level: mid
access: free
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
---

## Trả lời ngắn

**Application service điều phối một use case** (load, gọi domain, lưu, transaction), mỏng và không chứa quy tắc. **Domain service chứa quy tắc nghiệp vụ** không thuộc về entity nào, không biết transaction hay HTTP.

```mermaid
flowchart TD
  C["Controller"] --> A["Application service<br/>transaction, phân quyền"]
  A -->|"load, save"| R["Repository interface<br/>ở tầng domain"]
  A --> D["Domain service<br/>quy tắc liên aggregate"]
  D --> E["Aggregate"]
```

**3 ý phải nói:**

1. Application service: **điều phối, mỏng**, biết transaction, phân quyền, phát event.
2. Domain service: quy tắc **liên nhiều aggregate** (phí chuyển tiền giữa hai tài khoản); logic vào **entity/value object trước tiên**.
3. **Repository interface ở domain**, cạnh aggregate nó lưu; implementation ở **infrastructure**.

## 1. Hai loại service trông thế nào?

```java
// domain: quy tắc thuần, không annotation framework
public class TransferPolicy {
    public Money feeFor(Account from, Account to, Money amount) {
        return from.bank().equals(to.bank()) ? Money.zero(amount.currency()) : amount.percent(0.1);
    }
}

// application: điều phối
@Service
class TransferMoneyService {
    @Transactional
    public void transfer(TransferCmd cmd) {
        var from = accounts.findById(cmd.from()).orElseThrow();
        var to   = accounts.findById(cmd.to()).orElseThrow();
        var fee  = policy.feeFor(from, to, cmd.amount());
        from.withdraw(cmd.amount().plus(fee));
        to.deposit(cmd.amount());
        events.publish(new MoneyTransferred(cmd.from(), cmd.to(), cmd.amount()));
    }
}
```

## 2. Khác nhau ở đâu?

| Tiêu chí | Application service | Domain service |
|---|---|---|
| Chứa | luồng use case | quy tắc nghiệp vụ |
| Biết transaction, security | Có | Không |
| Phụ thuộc | repository, port, domain | chỉ domain |
| Test | integration/fake | unit test thuần |

## 3. Dấu hiệu đặt sai chỗ?

- **Application service đầy `if` nghiệp vụ**: anemic domain model (entity chỉ có getter/setter).
- **Domain service gọi repository/HTTP**: lẫn hạ tầng vào domain.
- Ưu tiên đặt logic vào **entity/value object trước**; domain service khi không có chỗ tự nhiên.

## 4. Vì sao repository interface ở domain?

- Domain nói "tôi cần lưu và tìm `Order`" **bằng ngôn ngữ của nó**; infrastructure (JPA, JDBC) hiện thực.
- **Chiều phụ thuộc hướng vào domain** (DIP): đổi persistence không chạm domain, test dùng fake in-memory.
- **Mỗi aggregate root một repository**; không có repository cho entity con.

## Câu hỏi nối tiếp

- **Repository trả DTO cho màn hình được không?** Nên trả aggregate hoàn chỉnh; query đọc phức tạp đi đường riêng (CQRS nhẹ).
- **Anemic domain model có lúc nào chấp nhận được?** Với CRUD đơn giản, transaction script là đủ.
- **Bẫy:** "Mọi logic để ở `@Service` là đúng DDD." Đó là transaction script; DDD đặt hành vi vào domain model.
