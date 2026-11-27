---
title: "Một unit test tốt trông như thế nào với AAA và JUnit 5?"
level: junior
access: free
order: 10
tags: [unit-test, junit5]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, test-pyramid-what-to-unit-test]
---

## Trả lời ngắn

Unit test tốt kiểm **một hành vi**, chạy nhanh (mili giây), tất định, độc lập với test khác và không chạm DB/mạng. Cấu trúc theo AAA: Arrange chuẩn bị dữ liệu và phụ thuộc, Act gọi đúng một hành động, Assert kiểm kết quả. Tên test mô tả hành vi, ví dụ `shouldRejectOrder_whenStockIsInsufficient`, để khi fail người đọc hiểu ngay cái gì hỏng.

## Giải thích sâu

```java
class PricingServiceTest {
    Clock clock = Clock.fixed(Instant.parse("2026-11-27T10:00:00Z"), ZoneOffset.UTC);
    PricingService service = new PricingService(clock);

    @Test
    void appliesBlackFridayDiscount() {
        var cart = new Cart(List.of(new Item("A", 100_000)));   // Arrange
        long total = service.total(cart);                       // Act
        assertThat(total).isEqualTo(80_000);                    // Assert
    }

    @ParameterizedTest
    @CsvSource({"0, 0", "99999, 99999", "100000, 80000"})
    void discountBoundaries(long input, long expected) { /* ... */ }
}
```

### JUnit 5 khác JUnit 4

| JUnit 4 | JUnit 5 |
|---|---|
| `@Before`, `@BeforeClass` | `@BeforeEach`, `@BeforeAll` |
| `@RunWith(...)` một runner | `@ExtendWith(...)` nhiều extension |
| `@Test(expected = ...)` | `assertThrows(...)` trả về exception để kiểm tiếp |
| `@Ignore` | `@Disabled` |
| — | `@ParameterizedTest`, `@Nested`, `@DisplayName`, `@Tag` |

JUnit 5 gồm Platform (chạy test), Jupiter (API mới), Vintage (chạy test JUnit 4 cũ). Class và method test không cần `public`. JUnit 6 (Spring Boot 4 dùng bản này) giữ nguyên API Jupiter, cần Java 17+, cho ba phần chung một số version và đánh dấu Vintage là deprecated.

### Code phụ thuộc thời gian

Đừng gọi `LocalDateTime.now()` trực tiếp. Inject `java.time.Clock` và trong test dùng `Clock.fixed(...)`; muốn thời gian trôi thì dùng một clock tự viết có `advance(Duration)`. Cách này cũng áp dụng cho UUID và số ngẫu nhiên: inject nguồn sinh để test kiểm soát được.

## Mẹo trả lời / Câu hỏi nối tiếp

- Một test có thể có nhiều `assert` nếu cùng kiểm một hành vi; dùng `assertAll` hoặc AssertJ `SoftAssertions` để thấy hết lỗi.
- Hỏi tiếp: TDD có viết test trước cho mọi thứ? Hợp nhất với logic nghiệp vụ rõ ràng và bug fix (viết test tái hiện trước); với code khám phá, UI, glue code thì linh hoạt.
- **Hiểu lầm thường gặp:** test dùng `Thread.sleep` để chờ thời gian là ổn. Nó chậm và flaky; kiểm soát thời gian bằng `Clock` hoặc dùng Awaitility cho code bất đồng bộ.
