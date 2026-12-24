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

Mapper đi qua **`SqlSessionTemplate`**. Có `@Transactional` thì template dùng chung **một `SqlSession` và một connection** cho cả method; Spring commit hoặc rollback.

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
3. Rollback mặc định chỉ với `RuntimeException`.

## 1. SqlSessionTemplate giải quyết gì?

`SqlSession` gốc không an toàn khi nhiều thread dùng chung. Template thì dùng chung được: mỗi lần gọi, nó lấy session gắn với transaction của thread hiện tại.

Giống quầy giao dịch: mỗi khách một phiếu riêng, dù cùng một quầy.

## 2. Không có `@Transactional` thì sao?

- Mỗi câu SQL mở một session mới, chạy xong tự commit.
- Hai câu `insert` liên tiếp: câu đầu đã lưu dù câu sau lỗi.
- Cache cấp 1 không có tác dụng giữa hai lần gọi.

## 3. Bẫy hay gặp?

| Tình huống | Hậu quả |
| --- | --- |
| Gọi method `@Transactional` trong cùng class | không qua proxy, không có transaction |
| Ném checked exception | Spring commit, trừ khi có `rollbackFor` |
| Tự `openSession()` từ `SqlSessionFactory` | Spring không quản session: phải tự flush và tự đóng |

## Câu hỏi nối tiếp

- **Dùng chung với JPA trong một transaction?** Được, nếu chung `DataSource` và dùng `JpaTransactionManager`.
- **Kiểm transaction có chạy?** Bật log `org.springframework.jdbc` mức `DEBUG` (Spring Boot dùng `JdbcTransactionManager`, nằm trong package `jdbc.support`).
- **Bẫy:** "Mapper tự quản transaction." Spring quản; mapper chỉ mượn connection.
