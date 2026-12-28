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

Stub trả dữ liệu dựng sẵn để code chạy tiếp, ta kiểm kết quả. Mock cho ta kiểm một method có được gọi không. Spy bọc object thật, chỉ ghi đè vài method.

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

## 1. Test `checkout` dùng cả stub lẫn mock

Test `checkout` không nên gọi cổng thanh toán thật, nên ta định sẵn cho `gateway.charge` trả về `OK`. Nhờ đó code đi tiếp tới bước lưu đơn, và dòng cuối kiểm `repo.save` đã được gọi.

```java
when(gateway.charge(any())).thenReturn(new ChargeResult("OK")); // stub
service.checkout(cart);
verify(repo).save(any(Order.class));                            // mock
```

Cả `gateway` và `repo` đều tạo bằng `mock()` hoặc `@Mock`. Gọi là stub hay mock tuỳ vào việc test dùng nó để cấp dữ liệu hay để kiểm lời gọi.

## 2. Stub một spy phải dùng `doReturn`

Spy chạy code thật nếu chưa được stub. Java tính `list.get(0)` trước rồi mới gọi `when(...)`, nên với list rỗng, exception văng ra trước khi stub kịp đăng ký.

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");  // gọi get(0) thật: IndexOutOfBoundsException
doReturn("x").when(list).get(0);    // không gọi method thật
```

Nếu phải spy chính class đang test, class đó thường ôm quá nhiều việc. Nên tách phần cần giả ra thành một phụ thuộc riêng.

## 3. `UnnecessaryStubbingException` báo stub không được dùng

`MockitoExtension` mặc định chạy ở chế độ strict và làm test đỏ khi có stub không ai gọi tới. Nếu đó là setup thừa thì xoá. Nhưng cũng nên xem lại code có rẽ sang nhánh khác với nhánh bạn định test hay không. Chỉ dùng `lenient()` khi stub nằm trong phần setup chung và có test thật sự không cần nó.

## Câu hỏi nối tiếp

- **Khi nào nên `verify`?** Khi tác dụng phụ chính là điều cần kiểm: gửi email, gọi thanh toán, publish event.
- **Không nên mock gì?** Value object, `List`, và thư viện chạy bản thật được ngay trong test.
- **Bẫy:** Thêm `verify` cho mọi lời gọi làm test bám vào cách cài đặt. Refactor xong, hành vi không đổi mà test vẫn đỏ.
