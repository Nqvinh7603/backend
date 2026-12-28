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

Test chức năng vẫn xanh khi có N+1, vì dữ liệu trả về đúng. Muốn chặn thì viết test đếm câu SQL: seed nhiều bản ghi, assert số câu cố định.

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

## 1. Test chức năng không phát hiện được N+1

Một PR thêm tên khách hàng vào danh sách đơn. Code gọi `order.getCustomer().getName()` trong vòng lặp, JSON trả về đúng, CI xanh. Trên máy dev có vài đơn nên cũng không thấy chậm. Lên production, trang 20 đơn chạy 1 câu lấy danh sách và tới 20 câu lấy khách hàng.

## 2. Test đếm câu SQL với Hibernate Statistics

Bật `hibernate.generate_statistics=true` trong cấu hình test rồi đọc bộ đếm:

```java
@Test
void listRecentOrdersUsesFixedQueries() {
    seedOrders(20);                               // 20 order, mỗi order 3 item
    em.flush(); em.clear();                       // không thì order còn trong context, N+1 không lộ
    stats.clear();                                // emf.unwrap(SessionFactory.class).getStatistics()
    orderService.listRecent();
    assertThat(stats.getPrepareStatementCount()).isLessThanOrEqualTo(2);  // N+1 ra 21
}
```

Chạy với DB thật (`@DataJpaTest` và Testcontainers) để SQL giống production. Seed 1 order thì N+1 cũng chỉ ra 2 câu và test vẫn xanh, nên phải seed nhiều.

Statistics chỉ đếm câu do Hibernate chạy. Service có dùng `JdbcTemplate` thì thay bằng datasource-proxy, nó bọc `DataSource` nên đếm được mọi câu. p6spy in từng câu ra log, hợp để đọc bằng mắt.

## 3. Theo dõi SELECT lặp ở staging và production

Không phải endpoint nào cũng có test đếm câu. Ở staging, bật statistics để Hibernate ghi "Session Metrics" kèm số câu JDBC của mỗi session. Ở production, APM như Sentry hay Datadog đánh dấu request chạy cùng một câu SELECT nhiều lần.

## Câu hỏi nối tiếp

- **Đặt ngưỡng bao nhiêu?** Đúng số câu hiện tại. Ai thêm câu thì test đỏ và phải xem lại.
- **Bật statistics trên prod được không?** Được nhưng tốn thêm một chút; thường chỉ bật ở test và staging.
- **Bẫy:** Quên `em.clear()` sau khi seed thì entity lấy từ bộ nhớ, test xanh dù code vẫn dính [N+1](https://steelreed.com/interview/jpa-hibernate/jpa-n-plus-one-problem/).
