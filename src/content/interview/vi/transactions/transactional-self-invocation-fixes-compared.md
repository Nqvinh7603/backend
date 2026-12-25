---
title: "Biết self-invocation làm mất @Transactional rồi. Có những cách sửa nào, chọn cách nào?"
level: mid
access: pro
order: 420
subtopic: spring-transactional
tier: extended
tags: [transactional, self-invocation, spring-aop, proxy, transactiontemplate]
posts: []
related: [transactional-self-invocation-rollback-rules, spring-jdk-dynamic-proxy-vs-cglib, spring-async-pitfalls]
quiz:
  question: "Method `importFile()` gọi API ngoài 5 giây rồi mới ghi DB. Bạn chỉ muốn transaction bao phần ghi. Cách nào gọn nhất?"
  options:
    - "Đặt `@Transactional` lên `importFile()`"
    - "Tách phần ghi ra `private` method có `@Transactional`"
    - "Bọc phần ghi bằng `TransactionTemplate.executeWithoutResult(...)`"
    - "Bật `exposeProxy` rồi gọi `AopContext.currentProxy()`"
  answer: 2
  why: "`TransactionTemplate` mở transaction đúng đoạn code cần, không phụ thuộc proxy. Đặt annotation lên cả method thì giữ connection suốt 5 giây chờ API; method private không qua proxy nên annotation vô tác dụng."
  wrong:
    - "Transaction sẽ bao cả 5 giây gọi API, giữ một connection suốt thời gian đó."
    - "Gọi method trong cùng class không đi qua proxy, và method `private` cũng không proxy được, nên annotation bị bỏ qua."
    - "Chạy được, nhưng không gọn: phải bật cấu hình, method ghi phải `public`, và code dính chặt vào Spring AOP."
---

## Trả lời ngắn

Cách mặc định: **tách method sang bean khác**. Cần transaction cho **một đoạn** trong method: dùng **`TransactionTemplate`**. Tự inject chính mình, `AopContext` hay AspectJ chạy được nhưng chỉ dùng khi có lý do.

```mermaid
flowchart TD
  Q{"Cần transaction cho gì?"} -->|"cả một việc riêng"| B["Tách sang bean khác"]
  Q -->|"một đoạn trong method"| T["TransactionTemplate"]
  Q -->|"không tách được, code cũ"| S["@Lazy self-inject"]
  Q -->|"cả private, self-call khắp nơi"| A["AspectJ weaving"]
```

**3 ý phải nói:**

1. Tách bean là cách sạch nhất.
2. `TransactionTemplate` cho ranh giới nhỏ, rõ.
3. Viết test kiểm transaction có thật.

## 1. So các cách

Giống muốn qua lễ tân (proxy): hoặc đi cửa trước, hoặc nhờ lễ tân dẫn vào.

| Cách | Ưu | Nhược |
|---|---|---|
| Tách bean (`OrderWriter`) | rõ, dễ test | thêm một class |
| `TransactionTemplate` | ranh giới đúng đoạn cần | code dài hơn annotation |
| `@Lazy` inject chính mình | sửa nhanh | khó đọc, gần vòng phụ thuộc |
| `AopContext.currentProxy()` | không đổi cấu trúc | gắn code vào Spring AOP |
| AspectJ mode | chạy cả self-call, private | cần weaving lúc build/load |

## 2. TransactionTemplate trông thế nào?

```java
public void importFile(Path file) {
    var rows = partnerClient.fetch(file);          // 5 giây, ngoài transaction
    tx.executeWithoutResult(status -> repo.saveAll(rows));
}
```

## 3. Kiểm thế nào là đã có transaction?

```java
assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
```

Đặt trong method cần transaction khi test, hoặc bật log `org.springframework.transaction` mức DEBUG.

## Câu hỏi nối tiếp

- **`@Async`, `@Cacheable`, `@Retryable` có bị giống vậy không?** Có, đều qua proxy; xem [bẫy @Async](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).
- **Vì sao self-call bỏ qua proxy?** Xem [self-invocation và rollback](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/).
- **Bẫy:** "Đổi method sang `public` là xong." Public vẫn bỏ qua proxy khi gọi bằng `this`.
