---
title: "Mock, stub và spy khác nhau thế nào khi dùng Mockito?"
level: junior
access: free
order: 20
tags: [mockito, mock, test-double]
posts: [unit-test-junit-5-va-mockito]
related: [unit-test-aaa-junit5, test-pyramid-what-to-unit-test, spring-boot-slice-tests]
---

## Trả lời ngắn

Stub là test double trả về dữ liệu dựng sẵn để code chạy được — ta kiểm **kết quả**. Mock là double mà ta **kiểm tra tương tác**: method nào được gọi, với đối số gì, bao nhiêu lần. Spy bọc một object thật: mặc định gọi code thật, chỉ ghi đè vài method. Trong Mockito, `mock()` tạo được cả stub (`when...thenReturn`) lẫn mock (`verify`); spy tạo bằng `spy()`.

## Giải thích sâu

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock PaymentGateway gateway;
    @Mock OrderRepository repo;
    @InjectMocks OrderService service;
    @Captor ArgumentCaptor<Order> orderCaptor;

    @Test
    void savesPaidOrder() {
        when(gateway.charge(any())).thenReturn(new ChargeResult("OK"));   // stub
        service.checkout(new Cart(/*...*/));
        verify(repo).save(orderCaptor.capture());                          // mock
        assertThat(orderCaptor.getValue().status()).isEqualTo(PAID);
    }
}
```

### ArgumentCaptor

Dùng khi object truyền vào phụ thuộc được tạo **bên trong** method cần test và bạn muốn kiểm nhiều field của nó. Nếu chỉ cần so một điều kiện đơn giản, `argThat(o -> o.total() == 100)` gọn hơn.

### Spy và doReturn

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");   // gọi get(0) THẬT trước -> IndexOutOfBoundsException
doReturn("x").when(list).get(0);     // không gọi method thật
```

Với spy, `when(spy.method())` thực thi method thật khi đang stub; `doReturn().when()` tránh điều đó. Spy thường là dấu hiệu class quá lớn — nên tách phụ thuộc ra.

### UnnecessaryStubbingException

Strict stubs (mặc định với `MockitoExtension`) báo lỗi khi có stub không được dùng tới: test thừa setup, hoặc tệ hơn, stub sai đối số nên code thật đi nhánh khác mà test vẫn pass. Cách xử lý: xoá stub thừa, chuyển stub dùng chung trong `@BeforeEach` vào từng test; chỉ dùng `lenient()` có chủ đích.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ưu tiên kiểm **trạng thái/kết quả**; chỉ `verify` cho tác dụng phụ quan trọng (gửi email, publish event, gọi thanh toán).
- Không mock value object, `List`, hay class bạn không sở hữu khi có thể dùng thật.
- **Hiểu lầm thường gặp:** càng nhiều `verify` test càng chắc. Verify chi tiết từng lời gọi khiến test gắn chặt vào cài đặt, refactor là vỡ dù hành vi không đổi.
