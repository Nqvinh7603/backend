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
  wrong:
    - "Test vẫn phụ thuộc ngày thật: chạy trên máy dev hay vào ngày khác là ra kết quả khác."
    - "Hạn coupon tính theo ngày nên không thể ngồi chờ, và code vẫn đọc giờ thật."
    - "Retry trong cùng một ngày vẫn ra cùng kết quả; nó chỉ giấu việc test phụ thuộc ngày chạy."
---

## Trả lời ngắn

Unit test tốt kiểm một hành vi, chạy nhanh, lần nào cũng cùng kết quả, không chạm DB hay mạng. Viết theo AAA: chuẩn bị, gọi, kiểm.

```mermaid
flowchart TD
  A["Arrange<br/>dữ liệu, phụ thuộc"] --> B["Act<br/>gọi một hành động"]
  B --> C["Assert<br/>kiểm kết quả"]
  C --> N["Tên test mô tả hành vi"]
```



**3 ý phải nói:**

1. Một hành vi, nhanh, độc lập với test khác.
2. Arrange, Act, Assert; tên test nói rõ hành vi.
3. Thời gian và số ngẫu nhiên: inject `Clock`.

## 1. Viết test theo Arrange, Act, Assert

Cửa hàng giảm 20% trong ngày 27/11. Test dưới đây tự đứng vào ngày đó, bỏ một món 100.000 đồng vào giỏ và đòi tổng tiền là 80.000. Ba dòng cuối đúng là ba chữ A.

```java
var service = new PricingService(Clock.fixed(Instant.parse("2026-11-27T10:00:00Z"), ZoneOffset.UTC));
var cart = new Cart(List.of(new Item("A", 100_000)));  // Arrange
long total = service.total(cart);                       // Act
assertThat(total).isEqualTo(80_000);                    // Assert
```

## 2. Test phụ thuộc ngày hiện tại sẽ tự đỏ

Nếu `PricingService` gọi thẳng `LocalDate.now()` thì sang 28/11 là hết giảm giá, code không đổi mà test đỏ. Cho service nhận `java.time.Clock` qua constructor, chạy thật thì truyền `Clock.systemUTC()`, trong test thì truyền `Clock.fixed(...)`. UUID và số ngẫu nhiên cũng làm vậy, đưa nguồn sinh từ ngoài vào.

## 3. Chuyển test JUnit 4 sang JUnit 5 và 6

Code cũ đổi sang bản mới chủ yếu là thay tên:

| JUnit 4 | JUnit 5 và 6 |
|---|---|
| `@Before` | `@BeforeEach` |
| `@Test(expected = ...)` | `assertThrows(...)` |
| `@RunWith` | `@ExtendWith` |

Muốn chạy một test với nhiều bộ dữ liệu thì dùng `@ParameterizedTest`.

## Câu hỏi nối tiếp

- **Nhiều assert trong một test được không?** Được nếu cùng kiểm một hành vi; dùng `assertAll` để thấy hết lỗi.
- **Spring Boot 4 dùng JUnit mấy?** JUnit 6, giữ nguyên API Jupiter, cần Java 17+.
- **Bẫy:** Chờ bằng `Thread.sleep(2000)` thì máy nhanh phí hai giây, máy chậm vẫn đỏ. Điều khiển thời gian bằng `Clock`.
