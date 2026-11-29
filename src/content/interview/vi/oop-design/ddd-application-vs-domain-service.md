---
title: "Application service khác domain service thế nào? Repository interface nên đặt ở đâu?"
level: mid
access: free
order: 720
subtopic: ddd
tags: [ddd, service, repository]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, hexagonal-ports-and-adapters, dependency-inversion-vs-injection]
---

## Trả lời ngắn

**Application service điều phối một use case**: load aggregate qua repository, gọi method domain, lưu lại, quản lý transaction, phân quyền, phát event; nó **mỏng, không chứa quy tắc nghiệp vụ**. **Domain service chứa quy tắc nghiệp vụ không thuộc tự nhiên về entity nào** (thường liên quan nhiều aggregate, như phí chuyển tiền giữa hai tài khoản), không biết transaction hay HTTP. **Repository interface đặt ở tầng domain**, cạnh aggregate nó lưu; implementation ở infrastructure.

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

## Tóm tắt

- Application service: điều phối, mỏng, biết transaction.
- Domain service: quy tắc nghiệp vụ liên nhiều entity, không biết hạ tầng.
- Logic vào entity/value object trước tiên.
- Repository interface ở domain, implementation ở infrastructure.

## Câu hỏi nối tiếp

- **Repository trả DTO cho màn hình được không?** Nên trả aggregate hoàn chỉnh; query đọc phức tạp đi đường riêng (CQRS nhẹ).
- **Anemic domain model có lúc nào chấp nhận được?** Với CRUD đơn giản, transaction script là đủ.
- **Bẫy:** "Mọi logic để ở `@Service` là đúng DDD." Đó là transaction script; DDD đặt hành vi vào domain model.
