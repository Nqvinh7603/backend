---
title: "Unit test một service bằng JUnit 6 và Mockito: test những ca nào, và kiểm \"lỗi thì không ghi gì\" ra sao?"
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

Dùng object thật cho class đang test và mock các phụ thuộc của nó. Viết một test cho ca thành công và mỗi ca lỗi một test. Ca lỗi kiểm cả exception lẫn `verify(..., never())`.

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

## 1. Test thanh toán thành công và thanh toán bị từ chối

Khi cổng thanh toán từ chối thẻ, `placeOrder` phải ném `PaymentDeclinedException` và không được lưu đơn nào. Đó là hai điều riêng, nên test thứ hai có hai dòng kiểm.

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

`service` là object thật, chỉ `payment` và `orders` là mock. `verify` chỉ dùng được trên mock hoặc spy.

## 2. Chọn ca test từ các nhánh của `placeOrder`

Đọc method từ trên xuống, mỗi chỗ có thể dừng sớm là một ca: giỏ không hợp lệ, hết hàng, thanh toán ném lỗi. Mỗi ca một test, đặt tên theo hành vi như `savesNothingWhenPaymentDeclined`, để khi đỏ chỉ cần đọc tên là biết hỏng gì.

Sau đó thêm các giá trị biên: giỏ rỗng, số lượng 0, tổng tiền đúng bằng hạn mức.

## Câu hỏi nối tiếp

- **`@InjectMocks` hay `new`?** `new OrderService(payment, orders)` rõ hơn, và constructor đổi thì test báo lỗi biên dịch.
- **Kiểm "không gửi email" thế nào?** `verifyNoInteractions(mailer)`.
- **Có nên `spy(service)` rồi stub vài method của nó?** Không, phần bị stub là code thật không còn được test.
- **Bẫy:** Ca lỗi chỉ có `assertThrows` là chưa đủ. Code gọi `save` trước rồi mới `charge` vẫn ném đúng exception, và test không phát hiện ra.
