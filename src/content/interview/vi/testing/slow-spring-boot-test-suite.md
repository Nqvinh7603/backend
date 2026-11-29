---
title: "Bộ test Spring Boot của team chạy mất 15 phút, bạn điều tra và tăng tốc thế nào?"
level: senior
access: pro
order: 230
subtopic: integration-tests
tags: [spring-boot, test-performance, ci]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, testcontainers-vs-h2-integration-tests]
---

## Trả lời ngắn

**Đo trước khi sửa**: có bao nhiêu Spring context được tạo và vì sao, test class nào chiếm nhiều thời gian nhất. Nguyên nhân hay gặp nhất là **context cache bị phá**: mỗi tổ hợp `@MockitoBean`, property, profile khác nhau tạo một context mới, cộng thêm `@DirtiesContext`. Gom cấu hình để dùng chung context, **dùng chung container** Testcontainers, **đẩy logic xuống unit test**, và **chạy song song** trên CI.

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

## Tóm tắt

- Đo số context và class chậm nhất trước.
- Context cache bị phá là thủ phạm chính.
- Meta-annotation chung, bỏ `@DirtiesContext`, container singleton.
- Logic xuống unit test; integration test chạy song song.

## Câu hỏi nối tiếp

- **Kết quả kỳ vọng?** Từ 40 context xuống 5 thường cắt hơn một nửa thời gian.
- **Test flaky khi chạy song song?** Thường do dữ liệu dùng chung hoặc trạng thái static; dùng dữ liệu ngẫu nhiên và schema riêng.
- **Vì sao `@MockitoBean` làm chậm?** Mỗi tổ hợp mock khác nhau là một khoá cache khác, nên một context mới.
- **Bẫy:** "Chậm vì có quá nhiều test." Thường do số lần khởi động context, không phải số test.
