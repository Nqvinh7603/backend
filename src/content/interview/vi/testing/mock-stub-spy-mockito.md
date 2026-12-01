---
title: "Mock, stub và spy khác nhau thế nào khi dùng Mockito?"
level: junior
access: free
order: 130
subtopic: unit-tests
tags: [mockito, mock, test-double]
posts: [unit-test-junit-5-va-mockito]
related: [unit-test-aaa-junit5, test-pyramid-what-to-unit-test, spring-boot-slice-tests]
quiz:
  question: "`list` là `spy(new ArrayList<String>())` đang rỗng. Dòng `when(list.get(0)).thenReturn(item)` ném `IndexOutOfBoundsException`. Vì sao, sửa thế nào?"
  options:
    - "Spy không stub được; phải đổi sang `mock()`"
    - "Thiếu `@ExtendWith(MockitoExtension.class)` nên stub chưa bật"
    - "List rỗng nên index 0 không bao giờ stub được"
    - "`when` gọi `get(0)` thật; dùng `doReturn(item).when(list).get(0)`"
  answer: 3
  why: "Spy gọi code thật mặc định, nên `when(list.get(0))` chạy `get` thật trước khi kịp stub. `doReturn(...).when(...)` đăng ký stub mà không gọi method thật."
---

## Trả lời ngắn

**Stub** trả dữ liệu dựng sẵn và ta kiểm **kết quả**; **mock** là double mà ta **kiểm tương tác**; **spy** bọc object thật, chỉ ghi đè vài method. Trong Mockito, `mock()` làm được cả stub (`when...thenReturn`) lẫn mock (`verify`).

```mermaid
flowchart TD
  T["Test double"] --> S["Stub: when...thenReturn<br/>kiểm kết quả"]
  T --> K["Mock: verify<br/>kiểm tương tác"]
  T --> P["Spy: bọc object thật<br/>ghi đè vài method"]
```

**3 ý phải nói:**

1. **Stub**: dữ liệu dựng sẵn, kiểm kết quả; **mock**: kiểm method nào được gọi, đối số gì, bao nhiêu lần bằng **`verify`**.
2. **Spy** gọi code thật mặc định; stub spy bằng **`doReturn`**.
3. **Strict stubs** của Mockito báo `UnnecessaryStubbingException` khi có stub thừa hoặc sai.

## 1. Stub và mock trong một test?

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

**`ArgumentCaptor`**: dùng khi object truyền vào được tạo **bên trong** method cần test và cần kiểm nhiều field. Chỉ một điều kiện đơn giản thì `argThat(o -> o.total() == 100)` gọn hơn.

## 2. Spy có bẫy gì?

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");   // gọi get(0) THẬT trước → IndexOutOfBoundsException
doReturn("x").when(list).get(0);     // không gọi method thật
```

Với spy, `when(spy.method())` chạy method thật lúc stub; dùng `doReturn().when()`. Cần spy thường là dấu hiệu **class quá lớn**: nên tách phụ thuộc ra.

## 3. `UnnecessaryStubbingException` báo gì?

Strict stubs (mặc định với `MockitoExtension`) báo khi có stub không được dùng: setup thừa, hoặc tệ hơn, **stub sai đối số** nên code đi nhánh khác mà test vẫn pass.

- Xoá stub thừa.
- Chuyển stub dùng chung trong `@BeforeEach` vào từng test.
- Chỉ dùng `lenient()` có chủ đích.

## Câu hỏi nối tiếp

- **Khi nào nên `verify`?** Chỉ cho tác dụng phụ quan trọng: gửi email, publish event, gọi thanh toán; còn lại kiểm trạng thái/kết quả.
- **Mock những gì không nên?** Value object, `List`, class bạn không sở hữu khi dùng được bản thật.
- **`@InjectMocks` inject thế nào?** Ưu tiên constructor, rồi setter, rồi field.
- **Bẫy:** "Càng nhiều `verify` test càng chắc." Verify từng lời gọi làm test dính chặt vào cài đặt: refactor là vỡ dù hành vi không đổi.
