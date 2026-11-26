---
title: "Factory Method khác Abstract Factory thế nào? Review một factory dùng switch ra sao?"
level: junior
access: pro
order: 180
tags: [factory, creational-pattern, spring]
posts: [adapter-va-factory-pattern]
related: [static-factory-vs-builder, strategy-pattern-spring]
---

## Trả lời ngắn

Factory Method: lớp cha định nghĩa một method tạo object, lớp con override để quyết định tạo *một* sản phẩm cụ thể nào — dựa trên kế thừa. Abstract Factory: một object cung cấp nhiều method tạo ra *một họ* sản phẩm đi cùng nhau (button + checkbox cùng theme, hay connection + statement cùng một DB) — dựa trên composition. Trong Spring, thường gặp nhất là một "simple factory" chọn implementation theo key.

## Giải thích sâu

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

### Review factory dùng `switch` có nhánh `default`
```java
PaymentGateway of(String type) {
    switch (type) {
        case "VNPAY": return vnpay;
        case "MOMO":  return momo;
        default:      return vnpay;   // nguy hiểm
    }
}
```
Góp ý:
- `default` trả về một gateway "mặc định" làm lỗi dữ liệu (typo `"MOMO "`, loại mới) bị nuốt âm thầm và tiền đi nhầm cổng. Fail fast: ném `IllegalArgumentException` có giá trị nhận được.
- Dùng `enum` thay `String` để compiler kiểm tra; với switch expression trên enum/sealed, bỏ `default` để compiler báo thiếu case.
- Thêm loại mới phải sửa factory (vi phạm OCP). Trong Spring, tiêm `List<PaymentGateway>` rồi dựng `Map<PaymentMethod, PaymentGateway>`, kiểm tra trùng key lúc khởi động.

## Mẹo trả lời / Câu hỏi nối tiếp

- Phân biệt rõ ba thứ: static factory method, simple factory, Factory Method pattern (GoF).
- JDK: `Calendar.getInstance()`, `DocumentBuilderFactory`; Spring: `FactoryBean`, `BeanFactory`.
- Senior: nhấn mạnh fail fast và validate cấu hình lúc startup thay vì lúc request đầu tiên.
- **Hiểu lầm thường gặp:** "Abstract Factory là factory có method abstract". Điểm cốt lõi là tạo một họ object tương thích với nhau.
