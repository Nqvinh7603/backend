---
title: "Application service khác domain service thế nào? Repository interface nên đặt ở đâu?"
level: mid
access: free
order: 320
tags: [ddd, service, repository]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, hexagonal-ports-and-adapters, dependency-inversion-vs-injection]
---

## Trả lời ngắn

Application service điều phối một use case: load aggregate qua repository, gọi method domain, lưu lại, quản lý transaction, phân quyền, phát event — nó mỏng và không chứa quy tắc nghiệp vụ. Domain service chứa quy tắc nghiệp vụ không thuộc tự nhiên về một entity nào (thường liên quan nhiều aggregate, như tính phí chuyển tiền giữa hai tài khoản), không biết transaction hay HTTP. Repository interface đặt ở tầng domain, cạnh aggregate nó lưu; implementation ở infrastructure.

## Giải thích sâu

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

| | Application service | Domain service |
|---|---|---|
| Chứa | Luồng use case | Quy tắc nghiệp vụ |
| Biết transaction, security | Có | Không |
| Phụ thuộc | Repository, port, domain | Chỉ domain |
| Test | Integration/fake | Unit test thuần |

Dấu hiệu sai: application service đầy `if` nghiệp vụ (anemic domain model — entity chỉ có getter/setter); domain service gọi repository/HTTP.

### Vì sao repository interface ở domain
Domain nói "tôi cần lưu và tìm `Order`" bằng ngôn ngữ của nó; infrastructure (JPA, JDBC) hiện thực. Chiều phụ thuộc hướng vào domain (DIP), đổi persistence không chạm domain, test dùng fake in-memory. Mỗi aggregate root một repository; không có repository cho entity con.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ưu tiên đặt logic vào entity/value object trước; domain service là lựa chọn khi không có chỗ tự nhiên.
- Repository trả về aggregate hoàn chỉnh, không phải DTO cho màn hình — query đọc phức tạp có thể đi đường riêng (CQRS nhẹ).
- Senior: nhận diện anemic domain model và lúc nào nó chấp nhận được (CRUD).
- **Hiểu lầm thường gặp:** "Mọi logic để ở `@Service` là đúng DDD". Đó là transaction script; DDD đặt hành vi vào domain model.
