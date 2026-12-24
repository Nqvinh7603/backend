---
title: "Mock, stub và spy khác nhau thế nào khi dùng Mockito?"
level: junior
access: pro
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
  wrong:
    - "Spy vẫn stub được, chỉ cần dùng cú pháp `doReturn(...).when(spy)` để không chạy method thật."
    - "Extension đó chỉ khởi tạo các field `@Mock`, `@Spy`. `spy(...)` gọi trực tiếp thì stub được ngay, không cần nó."
    - "Với `doReturn`, `get(0)` thật không chạy nên list rỗng vẫn stub được index 0."
---

## Trả lời ngắn

**Stub** trả dữ liệu dựng sẵn, ta kiểm **kết quả**. **Mock** cho ta kiểm **nó có được gọi không**. **Spy** bọc object thật, chỉ override vài method.

```mermaid
flowchart TD
  T["Test double"] --> S["Stub: when...thenReturn<br/>kiểm kết quả"]
  T --> K["Mock: verify<br/>kiểm tương tác"]
  T --> P["Spy: bọc object thật<br/>ghi đè vài method"]
```



**3 ý phải nói:**

1. Stub dùng `when...thenReturn`; mock kiểm bằng `verify`.
2. Spy gọi code thật; stub spy bằng `doReturn`.
3. Stub thừa bị báo `UnnecessaryStubbingException`.

## 1. Stub và mock trong một test?

Giống diễn tập: diễn viên đóng thế (stub) đọc thoại có sẵn, còn đạo diễn (mock) ghi lại ai đã nói gì.

```java
when(gateway.charge(any())).thenReturn(new ChargeResult("OK")); // stub
service.checkout(cart);
verify(repo).save(any(Order.class));                            // mock
```

## 2. Spy có bẫy gì?

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");  // gọi get(0) THẬT → IndexOutOfBoundsException
doReturn("x").when(list).get(0);    // đúng: không gọi method thật
```

Phải dùng spy thường là dấu hiệu class quá lớn, nên tách phụ thuộc ra.

## 3. `UnnecessaryStubbingException` nói gì?

Mockito (chế độ strict, mặc định với `MockitoExtension`) báo có stub **không ai dùng tới**.

- Có thể chỉ là setup thừa: xoá đi.
- Tệ hơn: stub **sai đối số**, code đi nhánh khác mà test vẫn xanh.
- `lenient()` chỉ dùng khi thật sự cần.

## Câu hỏi nối tiếp

- **Khi nào nên `verify`?** Cho tác dụng phụ quan trọng: gửi email, gọi thanh toán, publish event.
- **Không nên mock gì?** Value object, `List`, thư viện bên ngoài mà dùng bản thật được.
- **Bẫy:** "Càng nhiều `verify` test càng chắc." Test dính vào cách cài đặt, refactor là vỡ dù hành vi không đổi.
