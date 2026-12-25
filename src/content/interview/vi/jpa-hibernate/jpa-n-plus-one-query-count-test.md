---
title: "Đã sửa N+1 rồi, làm sao chặn nó quay lại sau vài sprint?"
level: mid
access: pro
order: 550
subtopic: queries-performance
tier: extended
tags: [n-plus-one, testing, hibernate-statistics, performance]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-n-plus-one-problem, jpa-entitygraph-vs-join-fetch, jpa-fetch-type-lazy-vs-eager, spring-boot-slice-tests]
quiz:
  question: "Test đếm câu SQL cho `GET /orders` chỉ seed 1 order và assert tối đa 2 câu. Vì sao test này vẫn có thể để lọt N+1?"
  options:
    - "Với 1 order, N+1 chỉ ra 2 câu nên trông như cách viết đúng"
    - "Hibernate không đếm được các câu SELECT sinh ra từ quan hệ lazy"
    - "Statistics của Hibernate chỉ đếm câu INSERT và UPDATE"
    - "Test đếm câu SQL chỉ cho kết quả đúng khi chạy trên production"
  answer: 0
  why: "N+1 là 1 câu lấy danh sách cộng N câu con. N = 1 cho ra 2 câu, trùng với cách đúng. Seed nhiều bản ghi thì số câu tăng theo N mới lộ ra."
  wrong:
    - "SELECT của quan hệ lazy cũng đi qua JDBC như mọi câu khác, nên bộ đếm vẫn thấy nó."
    - "Statistics đếm mọi câu lệnh được prepare, gồm cả SELECT; chỗ hổng là dữ liệu seed quá ít."
    - "Đếm câu SQL chạy đúng trong test với DB thật hoặc Testcontainers; chỉ cần seed đủ nhiều bản ghi."
---

## Trả lời ngắn

N+1 **không làm test đỏ**, chỉ chậm khi dữ liệu lớn. Chặn bằng **test đếm câu SQL**: seed nhiều bản ghi, assert số câu **cố định**.

```mermaid
flowchart TD
  A["Seed 20 order"] --> B["Gọi service / endpoint"]
  B --> C["Đếm câu SQL"]
  C --> D{"≤ 2 câu?"}
  D -->|"có"| E["Pass"]
  D -->|"không"| F["Fail: có câu lặp"]
```

**3 ý phải nói:**

1. Test chức năng không thấy N+1.
2. Số câu không được tăng theo số bản ghi.
3. Staging, prod: APM báo SELECT lặp.

## 1. Đếm câu SQL bằng gì?

Giống đồng hồ nước: vòi rỉ không ai thấy, nhìn công tơ mới biết.

- **Hibernate Statistics**: bật `hibernate.generate_statistics=true`, đọc `getPrepareStatementCount()`. Có sẵn, chỉ đếm câu Hibernate chạy.
- **datasource-proxy**: bọc `DataSource`, đếm mọi câu, kể cả `JdbcTemplate`.
- **p6spy**: in từng câu ra log, hợp để xem bằng mắt hơn là assert.

## 2. Test trông thế nào?

```java
@Test
void listRecentOrdersUsesFixedQueries() {
    seedOrders(20);                               // 20 order, mỗi order 3 item
    stats.clear();                                // emf.unwrap(SessionFactory.class).getStatistics()
    orderService.listRecent();
    assertThat(stats.getPrepareStatementCount()).isLessThanOrEqualTo(2);  // N+1 ra 21
}
```

Chạy với DB thật (`@DataJpaTest` + Testcontainers) để SQL giống prod.

## 3. Chỗ test chưa phủ thì sao?

- Staging bật statistics: Hibernate in "Session Metrics" với số câu JDBC mỗi session.
- APM (Sentry, Datadog…) gắn cờ request có cùng một câu SELECT lặp nhiều lần.

## Câu hỏi nối tiếp

- **Đặt ngưỡng bao nhiêu?** Đúng số câu hiện tại; ai thêm câu là test đỏ, buộc phải nhìn lại.
- **Bật statistics trên prod được không?** Tốn thêm một chút; thường chỉ bật ở test và staging.
- **Bẫy:** "Test pass với 1 bản ghi là hết N+1." Một bản ghi thì N+1 chỉ ra 2 câu; xem [N+1 là gì](https://steelreed.com/interview/jpa-hibernate/jpa-n-plus-one-problem/).
