---
title: "Bộ test Spring Boot của team chạy mất 15 phút, bạn điều tra và tăng tốc thế nào?"
level: senior
access: pro
order: 70
tags: [spring-boot, test-performance, ci]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, testcontainers-vs-h2-integration-tests]
---

## Trả lời ngắn

Đo trước khi sửa: đếm xem có bao nhiêu Spring context được tạo và vì sao, và test class nào chiếm nhiều thời gian nhất. Nguyên nhân phổ biến nhất là context cache bị phá — mỗi tổ hợp `@MockitoBean`, property, profile khác nhau tạo một context mới, cộng thêm `@DirtiesContext`. Gom cấu hình để các class dùng chung context, dùng chung container Testcontainers, đẩy logic xuống unit test, và chạy song song trên CI.

## Giải thích sâu

### Đo

- Bật `logging.level.org.springframework.test.context.cache=DEBUG` để xem số context và cache hit/miss.
- Báo cáo Surefire/Gradle: sắp class theo thời gian chạy. Thường 20% class chiếm 80% thời gian.
- Đo thời gian khởi động một context: 10–20 giây × 30 context đã là 5–10 phút.

### Sửa

1. **Chuẩn hoá context**: tạo vài base class hoặc meta-annotation (`@IntegrationTest`) với cùng bộ `@MockitoBean`, profile, property. Không thêm `@TestPropertySource` lẻ tẻ theo từng class.
2. **Bỏ `@DirtiesContext`**: thay bằng dọn dữ liệu giữa các test.
3. **Chọn đúng tầng**: test controller dùng `@WebMvcTest`, repository dùng `@DataJpaTest`; logic nghiệp vụ chuyển thành unit test thuần không có Spring.
4. **Testcontainers dùng chung**: một container cho cả JVM (singleton), không phải một container mỗi class.
5. **Tách và song song**: unit test (`surefire`) chạy mọi commit; integration test (`failsafe`) chạy song song nhiều fork, mỗi fork schema riêng; trên CI chia shard theo thời gian chạy.
6. **Khởi động nhanh hơn**: `spring.main.lazy-initialization=true` cho test, tắt các auto-configuration không cần.

### Kiểm soát lâu dài

Đặt ngân sách thời gian cho pipeline, theo dõi số context trong CI, và review annotation test khi code review.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu kết quả cụ thể: từ 40 context xuống 5 thường cắt hơn một nửa thời gian.
- Hỏi tiếp: test flaky khi chạy song song? Thường do dữ liệu dùng chung hoặc trạng thái static; dùng dữ liệu ngẫu nhiên và schema riêng.
- **Hiểu lầm thường gặp:** chậm là do có quá nhiều test. Thường là do số lần khởi động context, không phải số test.
