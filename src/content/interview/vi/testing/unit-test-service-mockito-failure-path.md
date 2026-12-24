---
title: "Unit test một service bằng JUnit 5 và Mockito: test những ca nào, và kiểm \"lỗi thì không ghi gì\" ra sao?"
level: junior
access: pro
order: 140
subtopic: unit-tests
tags: [junit5, mockito, unit-test, verify]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, unit-test-aaa-junit5, test-pyramid-what-to-unit-test]
quiz:
  question: "Test ca thanh toán bị từ chối của `OrderService.placeOrder`. Dòng nào chứng minh không có đơn nào được lưu?"
  options:
    - "`verify(orderService, never()).placeOrder(any())`"
    - "`assertNotNull(orderRepository)`"
    - "`verify(orderRepository, never()).save(any())`"
    - "`when(orderRepository.save(any())).thenReturn(null)`"
  answer: 2
  why: "`never()` trên mock repository khẳng định `save` không được gọi. Mock chính `orderService` thì test chẳng chạy code thật; stub `save` trả `null` không kiểm được gì."
  wrong:
    - "`orderService` là object thật đang được test, không phải mock nên không `verify` được; test còn phải gọi `placeOrder`."
    - "Dòng này chỉ cho biết mock repository tồn tại, không nói gì về việc `save` có được gọi hay không."
    - "Đây là stub để định sẵn giá trị trả về, không phải phép kiểm; `save` được gọi thì test vẫn xanh."
---

## Trả lời ngắn

Mock các **phụ thuộc**, dùng **object thật** cho class đang test. Viết **ca thành công**, **từng ca lỗi**, và ở ca lỗi **kiểm không có tác dụng phụ** bằng `verify(..., never())`.

```mermaid
flowchart TD
  T["OrderService thật"] --> P["mock PaymentGateway"]
  T --> R["mock OrderRepository"]
  P -->|"OK"| S["kiểm: save 1 lần"]
  P -->|"bị từ chối"| N["kiểm: ném lỗi, save never()"]
```

**3 ý phải nói:**

1. Không mock class đang test.
2. Ca lỗi quan trọng ngang ca đúng.
3. `never()` chứng minh không ghi.

## 1. Hai test trông thế nào?

Giống thử phanh xe: không chỉ thử xe chạy được, mà thử cả lúc phanh thì xe phải dừng.

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock PaymentGateway payment;
    @Mock OrderRepository orders;
    @InjectMocks OrderService service;

    @Test void savesOrderWhenPaymentSucceeds() {
        when(payment.charge(any())).thenReturn(Receipt.ok("tx-1"));
        service.placeOrder(cart());
        verify(orders).save(argThat(o -> o.status() == PAID));
    }

    @Test void savesNothingWhenPaymentDeclined() {
        when(payment.charge(any())).thenThrow(new PaymentDeclinedException());
        assertThrows(PaymentDeclinedException.class, () -> service.placeOrder(cart()));
        verify(orders, never()).save(any());
    }
}
```

## 2. Chọn ca test thế nào?

- **Ca đúng**: kết quả trả về và dữ liệu được lưu.
- **Ca lỗi**: đầu vào sai, phụ thuộc ném lỗi, hết hàng. Mỗi ca một test có tên nói rõ hành vi.
- **Ranh giới**: giỏ rỗng, số lượng 0, đúng hạn mức.

## Câu hỏi nối tiếp

- **`@InjectMocks` hay `new`?** `new OrderService(payment, orders)` rõ hơn và báo lỗi khi constructor đổi.
- **Kiểm "không gửi email" thế nào?** `verifyNoInteractions(mailer)`.
- **Bẫy:** "`spy(service)` rồi stub vài method của nó cho dễ." Khi đó bạn đang test bản đã sửa, không phải code thật.
