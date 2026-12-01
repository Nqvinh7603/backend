---
title: "Bộ test Spring Boot của team chạy mất 15 phút, bạn điều tra và tăng tốc thế nào?"
level: senior
access: pro
order: 230
subtopic: integration-tests
tags: [spring-boot, test-performance, ci]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, testcontainers-vs-h2-integration-tests]
quiz:
  question: "Log của bộ test cho thấy Spring context được dựng lại hơn 40 lần. Nguyên nhân hay gặp nhất là gì?"
  options:
    - "Các class khác nhau ở `@MockitoBean`, property, profile"
    - "JUnit 5 mặc định dựng lại context cho mỗi method test"
    - "Spring chỉ cache context khi test chạy song song"
    - "Testcontainers bắt mỗi class có context riêng"
  answer: 0
  why: "Spring cache context theo cấu hình; mỗi tổ hợp mock, property, profile khác nhau (hoặc `@DirtiesContext`) là một context mới. Gom về một meta-annotation chung để các class dùng lại cùng context."
---

## Trả lời ngắn

**Đo trước khi sửa**: bao nhiêu Spring context được tạo và vì sao, class nào chậm nhất. Thủ phạm hay gặp nhất là **context cache bị phá**; sửa bằng gom cấu hình, **dùng chung container**, **đẩy logic xuống unit test** và **chạy song song**.

```mermaid
flowchart TD
  M["Đo số context<br/>và class chậm nhất"] --> C["Context cache bị phá?"]
  C -->|"@MockitoBean, profile khác nhau"| G["Meta-annotation chung<br/>bỏ @DirtiesContext"]
  G --> T["Dùng chung container"]
  T --> U["Logic xuống unit test"]
  U --> P["Chạy song song trên CI"]
```

**3 ý phải nói:**

1. **Đo trước**: số context được tạo và test class chiếm nhiều thời gian nhất.
2. Mỗi tổ hợp `@MockitoBean`, property, profile khác nhau tạo **context mới**; gom bằng **meta-annotation chung**, bỏ **`@DirtiesContext`**.
3. **Container singleton** cho Testcontainers, đẩy logic xuống **unit test**, integration test **chạy song song**.

## 1. Đo bằng gì?

- **Log cache context**: `logging.level.org.springframework.test.context.cache=DEBUG` cho thấy số context và cache hit/miss.
- **Báo cáo Surefire/Gradle**: sắp class theo thời gian; thường 20% class chiếm 80% thời gian.
- **Tính nhẩm**: 10–20 giây khởi động × 30 context là 5–10 phút.

## 2. Sửa theo thứ tự nào?

1. **Chuẩn hoá context**: vài base class hoặc meta-annotation (`@IntegrationTest`) cùng bộ `@MockitoBean`, profile, property. Không thêm `@TestPropertySource` lẻ tẻ.
2. **Bỏ `@DirtiesContext`**: dọn dữ liệu giữa các test thay vì dựng lại context.
3. **Đúng tầng**: controller dùng `@WebMvcTest`, repository dùng `@DataJpaTest`; logic nghiệp vụ là unit test thuần, không Spring.
4. **Testcontainers dùng chung**: một container cho cả JVM (singleton), không phải mỗi class một cái.
5. **Tách và song song**: unit test (Surefire) chạy mọi commit; integration test (Failsafe) chạy nhiều fork, mỗi fork schema riêng; CI chia shard theo thời gian chạy.
6. **Khởi động nhanh hơn**: `spring.main.lazy-initialization=true` cho test, tắt auto-config không cần.

```java
@Target(TYPE) @Retention(RUNTIME)
@SpringBootTest @ActiveProfiles("test") @Import(SharedContainers.class)
public @interface IntegrationTest {}   // mọi class dùng chung một context
```

## 3. Giữ nhanh lâu dài?

- **Ngân sách thời gian** cho pipeline.
- **Theo dõi số context** trong CI.
- **Review annotation test** khi code review.

## Câu hỏi nối tiếp

- **Kết quả kỳ vọng?** Từ 40 context xuống 5 thường cắt hơn một nửa thời gian.
- **Test flaky khi chạy song song?** Thường do dữ liệu dùng chung hoặc trạng thái static; dùng dữ liệu ngẫu nhiên và schema riêng.
- **Vì sao `@MockitoBean` làm chậm?** Mỗi tổ hợp mock khác nhau là một khoá cache khác, nên một context mới.
- **Bẫy:** "Chậm vì có quá nhiều test." Thường do số lần khởi động context, không phải số test.
