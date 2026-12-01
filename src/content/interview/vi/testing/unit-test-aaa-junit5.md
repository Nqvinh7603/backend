---
title: "Một unit test tốt trông như thế nào với AAA và JUnit 5?"
level: junior
access: free
order: 120
subtopic: unit-tests
tags: [unit-test, junit5]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, test-pyramid-what-to-unit-test]
quiz:
  question: "Method kiểm tra coupon hết hạn bằng cách gọi `LocalDate.now()` bên trong. Viết unit test tất định thế nào?"
  options:
    - "Chỉ chạy test vào một ngày cố định trên CI"
    - "Dùng `Thread.sleep` chờ tới khi coupon hết hạn"
    - "Inject `Clock`; trong test truyền `Clock.fixed(...)`"
    - "Bọc assert trong retry để bỏ qua kết quả lệch"
  answer: 2
  why: "Inject `Clock` để code đọc giờ từ nguồn test kiểm soát, nên test luôn ra cùng kết quả. Phụ thuộc ngày chạy hay retry chỉ che giấu một test không tất định."
---

## Trả lời ngắn

Unit test tốt kiểm **một hành vi**, chạy nhanh, **tất định**, độc lập, không chạm DB/mạng. Cấu trúc theo **AAA**: **Arrange** chuẩn bị, **Act** gọi đúng một hành động, **Assert** kiểm kết quả.

```mermaid
flowchart TD
  A["Arrange<br/>dữ liệu, phụ thuộc"] --> B["Act<br/>gọi một hành động"]
  B --> C["Assert<br/>kiểm kết quả"]
  C --> N["Tên test mô tả hành vi"]
```

**3 ý phải nói:**

1. Một **hành vi**, nhanh (mili giây), **tất định**, độc lập với test khác.
2. **Arrange, Act, Assert**; tên test mô tả hành vi, như `shouldRejectOrder_whenStockIsInsufficient`.
3. Thời gian và ngẫu nhiên: **inject `Clock`** hoặc nguồn sinh để test luôn ra cùng kết quả.

## 1. Một test AAA trông thế nào?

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
    @CsvSource({"0, 0", "99999, 99999", "100000, 80000"})      // các mốc biên
    void discountBoundaries(long input, long expected) { /* ... */ }
}
```

## 2. JUnit 5 khác JUnit 4 ở đâu?

| JUnit 4 | JUnit 5 |
|---|---|
| `@Before`, `@BeforeClass` | `@BeforeEach`, `@BeforeAll` |
| `@RunWith(...)` một runner | `@ExtendWith(...)` nhiều extension |
| `@Test(expected = ...)` | `assertThrows(...)` trả exception để kiểm tiếp |
| `@Ignore` | `@Disabled` |
| | `@ParameterizedTest`, `@Nested`, `@DisplayName`, `@Tag` |

JUnit 5 gồm **Platform** (chạy test), **Jupiter** (API mới), **Vintage** (chạy test JUnit 4 cũ). Class và method test không cần `public`.

## 3. Code phụ thuộc thời gian test sao?

- Đừng gọi `LocalDateTime.now()` trực tiếp; **inject `java.time.Clock`**, trong test dùng `Clock.fixed(...)`.
- Muốn thời gian trôi: clock tự viết có `advance(Duration)`.
- Áp dụng tương tự cho **UUID và số ngẫu nhiên**: inject nguồn sinh.

## Câu hỏi nối tiếp

- **Nhiều assert trong một test được không?** Được nếu cùng kiểm một hành vi; `assertAll` hoặc AssertJ `SoftAssertions` để thấy hết lỗi.
- **JUnit 6 thay đổi gì?** Spring Boot 4 dùng JUnit 6: giữ nguyên API Jupiter, cần Java 17+, các phần chung một số version, Vintage bị đánh dấu deprecated.
- **TDD có viết test trước cho mọi thứ?** Hợp nhất với logic nghiệp vụ rõ ràng và bug fix; code khám phá hay glue code thì linh hoạt.
- **Bẫy:** "Dùng `Thread.sleep` để chờ là ổn." Nó chậm và flaky; kiểm soát thời gian bằng `Clock`, hoặc Awaitility cho code bất đồng bộ.
