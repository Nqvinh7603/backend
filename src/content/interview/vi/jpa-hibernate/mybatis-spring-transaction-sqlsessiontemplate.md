---
title: "MyBatis chạy trong @Transactional của Spring thế nào? SqlSessionTemplate làm gì?"
level: mid
access: pro_only
order: 680
subtopic: mybatis
tags: [mybatis, transaction, spring, sqlsessiontemplate]
posts: [mybatis-co-ban-spring-boot]
related: [mybatis-mapper-interface-proxy, mybatis-first-second-level-cache]
quiz:
  question: "Method `@Transactional` gọi `orderMapper.insert`, rồi `paymentMapper.insert` ném `RuntimeException`. Dòng order đã insert thì sao?"
  options:
    - "Vẫn còn, vì mỗi mapper tự commit sau mỗi câu"
    - "Vẫn còn, vì MyBatis không hiểu `@Transactional` của Spring"
    - "Bị rollback, vì hai mapper dùng chung một connection và transaction"
    - "Bị rollback chỉ khi bật cache cấp 2"
  answer: 2
  why: "`SqlSessionTemplate` lấy connection từ transaction hiện tại của Spring, nên mọi mapper trong method dùng chung nó. Exception runtime làm Spring rollback cả hai câu."
  wrong:
    - "Trong `@Transactional`, Spring tắt auto-commit và chỉ commit một lần khi method kết thúc êm đẹp."
    - "MyBatis-Spring nối vào transaction của Spring: `SqlSessionTemplate` lấy connection từ transaction đang chạy."
    - "Rollback là việc của transaction trên connection; cache cấp 2 chỉ ảnh hưởng tới việc đọc lại dữ liệu."
---

## Trả lời ngắn

Mapper đi qua `SqlSessionTemplate`. Có `@Transactional` thì cả method dùng chung một `SqlSession` và một connection; Spring lo commit hoặc rollback.

```mermaid
sequenceDiagram
  participant S as Service @Transactional
  participant T as SqlSessionTemplate
  participant DB
  S->>T: orderMapper.insert
  T->>DB: connection A: INSERT order
  S->>T: paymentMapper.insert
  T->>DB: connection A: INSERT payment
  S->>DB: Spring commit hoặc rollback
```

**3 ý phải nói:**

1. Mọi mapper trong một transaction dùng chung connection.
2. Không có transaction thì mỗi câu tự commit.
3. Mặc định rollback khi gặp `RuntimeException` hoặc `Error`.

## 1. `SqlSessionTemplate` chọn session theo transaction hiện tại

`orderMapper` là singleton, còn `SqlSession` gốc của MyBatis thì không an toàn khi nhiều thread dùng chung. `SqlSessionTemplate` giải quyết việc này: mỗi lần mapper được gọi, nó tìm session đang gắn với transaction của thread hiện tại rồi chạy câu SQL trên session ấy.

Nhờ vậy `orderMapper.insert` và `paymentMapper.insert` trong cùng method đi chung connection A. Câu thứ hai ném `RuntimeException` thì Spring rollback connection A, dòng order cũng mất theo.

## 2. Thiếu `@Transactional` thì mỗi câu tự commit

Lúc này mỗi lời gọi mapper mở một session riêng, chạy xong commit luôn. `INSERT order` đã nằm trong DB trước khi `INSERT payment` lỗi, và không còn gì để rollback. Cache cấp 1 cũng hết tác dụng giữa hai lần gọi, vì mỗi lần là một session mới.

## 3. Vì sao có `@Transactional` mà không rollback

Hay gặp nhất là gọi `this.save()` từ một method khác trong cùng class. Lời gọi không đi qua proxy của Spring nên transaction chưa từng được mở. Tách method đó sang bean khác là xong.

Kế đến là checked exception. Ném `IOException` thì Spring vẫn commit, trừ khi khai `rollbackFor = Exception.class`.

Còn nếu tự gọi `sqlSessionFactory.openSession()` thì Spring không quản session đó. Bạn phải tự flush và đóng, nên trong app Spring cứ inject mapper.

## Câu hỏi nối tiếp

- **Dùng chung với JPA trong một transaction?** Được, nếu chung `DataSource` và dùng `JpaTransactionManager`.
- **Kiểm transaction có chạy?** Bật log `org.springframework.jdbc` mức `DEBUG` (Spring Boot dùng `JdbcTransactionManager`, nằm trong package `jdbc.support`).
- **Bẫy:** Bắt exception trong method rồi chỉ ghi log. Spring không thấy lỗi nên commit, đơn hàng lưu lại mà thiếu thanh toán.
