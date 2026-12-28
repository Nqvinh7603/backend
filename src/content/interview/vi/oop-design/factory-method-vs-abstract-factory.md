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

Factory Method để lớp con quyết định tạo một sản phẩm. Abstract Factory tạo cả một họ sản phẩm đi cùng nhau. Spring hay gặp nhất factory chọn theo key.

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

## 1. Factory Method tạo một sản phẩm, Abstract Factory tạo một họ

Job gửi email và job gửi SMS chạy cùng một quy trình, chỉ khác cái `Sender`. Mỗi lớp con của `NotificationJob` override `createSender()` để trả về đúng loại của nó. Vậy là Factory Method.

```java
abstract class NotificationJob { abstract Sender createSender(); }   // Factory Method
interface CloudFactory { BlobClient blob(); QueueClient queue(); }  // Abstract Factory
class AwsFactory implements CloudFactory { ... }                    // S3 + SQS đi cùng nhau
```

`CloudFactory` thì trả về hai thứ phải khớp nhau: file để ở S3 thì hàng đợi là SQS, không lẫn sang hãng khác. Nếu bạn chỉ cần chọn một implementation theo key thì chưa cần tới nó.

## 2. Nhánh `default` trong factory che mất key sai

```java
default: return vnpay;   // nguy hiểm: key sai vẫn chạy
```

Key `"MOMO "` thừa dấu cách không khớp `case` nào nên rơi vào `default`. Khách chọn MoMo, tiền đi nhầm cổng, log không báo gì. Trả về một provider rỗng cũng tệ như vậy, vì lỗi bị nuốt mất.

Khi review, yêu cầu ném `IllegalArgumentException` kèm giá trị nhận được, và đổi `String` sang `enum` để compiler bắt lỗi gõ trong code. Với Spring, tiêm `List<PaymentGateway>`, dựng `Map` theo key rồi kiểm tra trùng hay thiếu ngay lúc khởi động.

## 3. Phân biệt bốn loại factory

| Loại | Ví dụ |
|---|---|
| Static factory method | `List.of`, `Integer.valueOf` |
| Simple factory theo key | `PaymentGatewayFactory.of(type)` |
| Factory Method (GoF) | `NotificationJob.createSender()` |
| Abstract Factory (GoF) | `CloudFactory` |

## Câu hỏi nối tiếp

- **Factory giúp gì so với `new`?** Code gọi chỉ biết interface; khởi tạo phức tạp (cấu hình, credential) gom về một chỗ.
- **Vì sao validate lúc startup?** Lỗi cấu hình lộ ngay khi deploy, không đợi request đầu tiên.
- **Bẫy:** Thấy method `abstract` mà gọi là Abstract Factory thì nhầm, vì Factory Method cũng có. Hãy nhìn xem nó tạo một sản phẩm hay một họ.
