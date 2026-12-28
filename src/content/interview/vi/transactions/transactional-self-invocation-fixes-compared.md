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
    - "Chạy được, nhưng không gọn: phải bật cấu hình, method ghi phải `public`, và code phụ thuộc chặt vào Spring AOP."
---

## Trả lời ngắn

Mặc định nên tách method sang bean khác. Tự inject chính mình, `AopContext` hay AspectJ cũng chạy được, nhưng chỉ dùng khi khó tách code.

```mermaid
flowchart TD
  Q{"Cần transaction cho gì?"} -->|"cả một việc riêng"| B["Tách sang bean khác"]
  Q -->|"một đoạn trong method"| T["TransactionTemplate"]
  Q -->|"không tách được, code cũ"| S["@Lazy self-inject"]
  Q -->|"cả private, self-call khắp nơi"| A["AspectJ weaving"]
```

**3 ý phải nói:**

1. Tách bean là cách mặc định.
2. `TransactionTemplate` khi chỉ một đoạn cần transaction.
3. Viết test kiểm transaction có thật.

## 1. Tách method sang bean khác để lời gọi đi qua proxy

`importFile()` gọi `this.saveRows()` thì lời gọi chạy thẳng vào object gốc, `@Transactional` trên `saveRows()` bị bỏ qua. Chuyển `saveRows()` sang một bean riêng như `OrderWriter` thì lời gọi lại qua proxy. Thêm một class, đổi lại nhìn vào là biết transaction bắt đầu ở đâu.

## 2. `TransactionTemplate` chỉ bọc đoạn ghi database

API đối tác dưới đây mất 5 giây. Đặt `@Transactional` lên cả method thì mỗi lần import giữ một connection suốt thời gian đó. `TransactionTemplate` không cần proxy và chỉ mở transaction ở dòng cuối:

```java
public void importFile(Path file) {
    var rows = partnerClient.fetch(file);          // 5 giây, ngoài transaction
    tx.executeWithoutResult(status -> repo.saveAll(rows));
}
```

## 3. Self-inject, `AopContext` và AspectJ khi khó tách code

Inject chính bean đó với `@Lazy` thì sửa nhanh nhưng khó đọc. `AopContext.currentProxy()` phải bật `exposeProxy` và buộc code vào Spring AOP. AspectJ xử lý được cả self-call lẫn method `private`, đổi lại phải cấu hình weaving lúc build hoặc lúc load class.

## 4. Kiểm trong test rằng transaction đang mở

Gọi dòng này từ bên trong method cần transaction:

```java
assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
```

Đừng gắn `@Transactional` lên chính test đó, vì transaction của test làm phép kiểm luôn đúng. Cũng có thể bật log DEBUG cho `org.springframework.transaction`.

## Câu hỏi nối tiếp

- **`@Async`, `@Cacheable`, `@Retryable` có bị giống vậy không?** Có, đều qua proxy; xem [bẫy @Async](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).
- **Vì sao self-call bỏ qua proxy?** Xem [self-invocation và rollback](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/).
- **Bẫy:** Đổi method từ `private` sang `public` rồi vẫn gọi bằng `this`. Lời gọi vẫn không qua proxy nên vẫn không có transaction.
