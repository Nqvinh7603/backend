---
title: "Factory Method khác Abstract Factory thế nào? Review một factory dùng switch ra sao?"
level: mid
access: pro
order: 330
subtopic: creational-patterns
tags: [factory, creational-pattern, spring]
posts: [adapter-va-factory-pattern]
related: [static-factory-vs-builder, strategy-pattern-spring]
quiz:
  question: "Factory chọn `PaymentProvider` theo key bằng `switch`, có nhánh `default -> new NoopProvider()`. Khi review, vấn đề chính là gì?"
  options:
    - "Nên đổi sang Abstract Factory vì có nhiều provider"
    - "Key sai bị nuốt im lặng; nên fail fast và validate lúc startup"
    - "`switch` chậm hơn `Map` nên ảnh hưởng hiệu năng đáng kể"
    - "Factory phải là lớp con override method tạo, không được dùng key"
  answer: 1
  why: "`default` im lặng biến key sai thành một provider không làm gì, lỗi lộ ra rất muộn. Abstract Factory dành cho một họ sản phẩm đi cùng nhau, không phải chỗ này."
  wrong:
    - "Abstract Factory tạo cả họ sản phẩm đi cùng nhau. Ở đây chỉ chọn một provider theo key."
    - "Chênh lệch giữa `switch` và `Map` không đáng kể so với một lần gọi cổng thanh toán."
    - "Đó là Factory Method kiểu GoF. Factory chọn theo key là dạng hợp lệ và rất phổ biến trong Spring."
---

## Trả lời ngắn

**Factory Method**: lớp con quyết định tạo **một sản phẩm**. **Abstract Factory**: tạo **cả một họ sản phẩm đi cùng nhau**. Spring hay gặp **factory chọn theo key**.

```mermaid
flowchart TD
  L["Spring inject list Impl"] --> F["Map key → Impl<br/>validate lúc startup"]
  R["Request kèm key"] --> F
  F -->|"có key"| I["Impl tương ứng"]
  F -->|"không có key"| E["Ném exception, fail fast"]
```

**3 ý phải nói:**

1. Factory Method: lớp con quyết định tạo gì.
2. Abstract Factory: một họ sản phẩm khớp nhau.
3. Key sai thì ném lỗi ngay.

## 1. Hai pattern trông thế nào?

Giống mua nội thất: Factory Method là thợ tự chọn kiểu ghế; Abstract Factory là mua **cả bộ** bàn ghế tủ cùng một phong cách.

```java
abstract class NotificationJob { abstract Sender createSender(); }   // Factory Method
interface CloudFactory { BlobClient blob(); QueueClient queue(); }  // Abstract Factory
class AwsFactory implements CloudFactory { ... }                    // S3 + SQS đi cùng nhau
```

## 2. Review factory dùng `switch` có `default` thế nào?

```java
default: return vnpay;   // nguy hiểm: key sai vẫn chạy
```

- `default` trả cổng mặc định: typo `"MOMO "` bị nuốt, **tiền đi nhầm cổng**. Ném `IllegalArgumentException` kèm giá trị nhận được.
- Dùng `enum` thay `String` để compiler kiểm tra.
- Spring: tiêm `List<PaymentGateway>`, dựng `Map` theo key, **kiểm tra trùng hay thiếu key lúc khởi động**.

## 3. Bốn loại "factory" khác nhau ra sao?

| Loại | Ví dụ |
|---|---|
| Static factory method | `List.of`, `Integer.valueOf` |
| Simple factory theo key | `PaymentGatewayFactory.of(type)` |
| Factory Method (GoF) | `NotificationJob.createSender()` |
| Abstract Factory (GoF) | `DocumentBuilderFactory` |

## Câu hỏi nối tiếp

- **Factory giúp gì so với `new`?** Code gọi chỉ biết interface; khởi tạo phức tạp (cấu hình, credential) gom về một chỗ.
- **Vì sao validate lúc startup?** Lỗi cấu hình lộ ngay khi deploy, không đợi request đầu tiên.
- **Bẫy:** "Abstract Factory là factory có method abstract." Cốt lõi là tạo một họ object khớp nhau.
