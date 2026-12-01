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
---

## Trả lời ngắn

**Factory Method**: lớp con override một method tạo để quyết định **một sản phẩm** (dựa trên kế thừa). **Abstract Factory**: một object tạo **cả một họ sản phẩm đi cùng nhau** (dựa trên composition). Trong Spring hay gặp nhất là **simple factory chọn implementation theo key**.

```mermaid
flowchart TD
  L["Spring inject list Impl"] --> F["Map key → Impl<br/>validate lúc startup"]
  R["Request kèm key"] --> F
  F -->|"có key"| I["Impl tương ứng"]
  F -->|"không có key"| E["Ném exception, fail fast"]
```

**3 ý phải nói:**

1. **Factory Method**: một sản phẩm, **lớp con quyết định** tạo gì.
2. **Abstract Factory**: **một họ sản phẩm** đi cùng nhau (button + checkbox cùng theme, connection + statement cùng một DB).
3. Factory theo key: **fail fast**, không `default` im lặng; Spring dựng map từ `List<Impl>`, **validate lúc startup**.

## 1. Hai pattern trông thế nào?

```java
// Factory Method
abstract class NotificationJob {
    abstract Sender createSender();              // lớp con quyết định
    void run(Message m) { createSender().send(m); }
}

// Abstract Factory: một họ sản phẩm nhất quán
interface CloudStorageFactory { BlobClient blob(); QueueClient queue(); }
class AwsFactory implements CloudStorageFactory { ... }   // S3 + SQS
class GcpFactory implements CloudStorageFactory { ... }   // GCS + Pub/Sub
```

## 2. Bốn loại "factory" khác nhau ra sao?

| Loại | Là gì | Ví dụ |
|---|---|---|
| Static factory method | method static thay constructor | `List.of`, `Calendar.getInstance()` |
| Simple factory | một chỗ chọn implementation theo key | `PaymentGatewayFactory.of(type)` |
| Factory Method (GoF) | lớp con override method tạo | `NotificationJob.createSender()` |
| Abstract Factory (GoF) | tạo cả một họ object tương thích | `DocumentBuilderFactory`, `CloudStorageFactory` |

## 3. Review factory dùng `switch` có `default` thế nào?

```java
PaymentGateway of(String type) {
    switch (type) {
        case "VNPAY": return vnpay;
        case "MOMO":  return momo;
        default:      return vnpay;   // nguy hiểm
    }
}
```

- **`default` trả gateway mặc định**: lỗi dữ liệu (typo `"MOMO "`, loại mới) bị nuốt âm thầm, **tiền đi nhầm cổng**. Fail fast: ném `IllegalArgumentException` kèm giá trị nhận được.
- **Dùng `enum` thay `String`** để compiler kiểm tra; switch expression trên enum/sealed bỏ `default` để compiler báo thiếu case.
- **Thêm loại phải sửa factory** (vi phạm OCP). Spring: tiêm `List<PaymentGateway>` rồi dựng `Map<PaymentMethod, PaymentGateway>`, **kiểm tra trùng key lúc khởi động**.

## Câu hỏi nối tiếp

- **Factory giúp gì so với `new` trực tiếp?** Code gọi chỉ biết interface (`PaymentGateway`), không biết `MomoGateway`; logic khởi tạo phức tạp (cấu hình, credential) gom về một chỗ, service gọn và dễ test.
- **Simple factory vi phạm OCP, có nên tránh?** Không cần tránh khi tập loại nhỏ và ít đổi: một `switch` trên enum dễ đọc hơn cả chục class factory. Loại thêm thường xuyên hoặc do module khác cắm vào thì chuyển sang registry/Factory Method.
- **Spring có factory nào?** `FactoryBean`, `BeanFactory`.
- **Vì sao validate lúc startup?** Lỗi cấu hình lộ ra ngay khi deploy, không đợi request đầu tiên.
- **Bẫy:** "Abstract Factory là factory có method abstract." Cốt lõi là tạo một họ object tương thích với nhau.
