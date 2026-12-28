---
title: Test API
goal: Tự động kiểm tra mã trả về, JSON và luật đăng nhập của controller, không cần bật server.
minutes: 40
---

Mở `ExpenseController`, xoá chữ `@Valid` trước `ExpenseRequest`, rồi chạy `ExpenseServiceTest`. Test vẫn xanh. Nhưng từ giờ API nhận cả số tiền -5, và không test nào phát hiện ra.

Unit test gọi thẳng `service.create(...)`, còn `@Valid` nằm ở controller và chỉ có tác dụng khi Spring xử lý request. Mã trả về, JSON, luật đăng nhập cũng vậy. Bạn hãy thêm lại `@Valid`, rồi viết test cho phần này.

## Dùng @WebMvcTest để chỉ khởi động phần web

Khởi động cả app thì phải có database. Spring cho bạn khởi động riêng một phần của app, test kiểu này gọi là slice test. `@WebMvcTest(ExpenseController.class)` chỉ khởi động phần web: controller đó, `ApiExceptionHandler`, phần đọc ghi JSON và `@Valid` đều là code thật. Service, repository, database và Tomcat thì không có, nên service phải thay bằng mock.

Request giả trong test phải mang thông tin của một người đã đăng nhập. Thêm thư viện này vào `pom.xml` rồi tải lại Maven:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security-oauth2-resource-server-test</artifactId>
    <scope>test</scope>
</dependency>
```

Dòng `scope` ghi `test`, nghĩa là thư viện chỉ có mặt lúc chạy test, không đi vào app.

## Viết test cho controller bằng MockMvcTester

Tạo `ExpenseControllerTest.java` cạnh `ExpenseServiceTest`:

```java
package com.example.expenses.expense;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

// ...

// Only the web layer: this controller, the exception handler and the security rules. No service, no database.
@WebMvcTest(ExpenseController.class)
@Import(SecurityConfig.class)
class ExpenseControllerTest {

    @Autowired
    private MockMvcTester mvc;

    @MockitoBean
    private ExpenseService expenseService;

    // The security rules need one to start. The tests never decode a real token: jwt() puts the user in directly.
    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void createsAnExpense() {
        when(expenseService.create(eq(1L), any()))
                .thenReturn(new ExpenseResponse(7L, LocalDate.of(2026, 12, 20), "Pho bo", 45_000, null));

        assertThat(mvc.post().uri("/api/expenses").with(user(1))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}
                        """))
                .hasStatus(HttpStatus.CREATED)
                .hasHeader(HttpHeaders.LOCATION, "/api/expenses/7")
                .bodyJson().isLenientlyEqualTo("""
                        {"id": 7, "spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}
                        """);
    }

    @Test
    void listsEveryInvalidField() {
        assertThat(mvc.post().uri("/api/expenses").with(user(1))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"spentOn": "2026-12-20", "note": " ", "amount": -5}
                        """))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().extractingPath("$.errors[*].field").asArray()
                .containsExactlyInAnyOrder("note", "amount");

        verifyNoInteractions(expenseService);
    }

    @Test
    void answers401WithoutAToken() {
        assertThat(mvc.get().uri("/api/expenses")).hasStatus(HttpStatus.UNAUTHORIZED);

        verifyNoInteractions(expenseService);
    }

    private RequestPostProcessor user(long id) {
        return jwt().jwt(token -> token.subject(Long.toString(id)));
    }
}
```

Bốn annotation cho Spring biết cần chuẩn bị gì:

- `@WebMvcTest` tạo các bean của phần web.
- `@Import(SecurityConfig.class)` thêm luật đăng nhập của bạn vào phần đó. Lát nữa bạn sẽ thử bỏ dòng này.
- `@Autowired` đặt bean có kiểu này vào trường. `MockMvcTester` là công cụ gửi request giả.
- `@MockitoBean` tạo mock và đăng ký nó làm bean, để controller dùng thay cho service thật.

Trong các hàm, `eq(1L)` là đúng số 1, `any()` là giá trị nào cũng được. `with(user(1))` cho biết request này của người dùng có id 1. `isLenientlyEqualTo` chỉ so các trường bạn ghi ra. `$.errors[*].field` lấy `field` của mọi phần tử trong mảng `errors`. `verifyNoInteractions` kiểm tra rằng mock không bị gọi lần nào.

Nếu quên `@MockitoBean` thì mọi test đỏ với một thông báo rất dài. Tìm chữ `No qualifying bean` trong đó:

```text
No qualifying bean of type 'com.example.expenses.expense.ExpenseService' available
```

Controller cần một `ExpenseService` mà phần web không có. Code cũ trên mạng ghi `@MockBean`, annotation đó đã bị bỏ từ Spring Boot 4.

## MockMvcTester gọi thẳng filter và DispatcherServlet

```mermaid
flowchart LR
    A["Test"] -->|"request giả"| B["Các filter bảo mật"]
    B -->|"được vào"| C["DispatcherServlet"]
    C -->|"JSON hợp lệ"| D["ExpenseController"]
    D --> E["ExpenseService giả"]
    B -->|"401"| A
    C -->|"400"| A
```

`MockMvcTester` không mở cổng nào. Nó tạo object request trong bộ nhớ rồi gọi thẳng các filter bảo mật và `DispatcherServlet`, đúng những phần chạy trong app thật. Vì vậy annotation, JSON và cách trả lỗi được kiểm tra thật, chỉ thiếu Tomcat và mạng.

Còn một chỗ khác app thật: `jwt()` đặt sẵn người dùng vào request, bỏ qua chữ ký và hạn của token.

Các bean được tạo một lần, dùng chung cho cả class. Sau mỗi test, Spring xoá những gì bạn đã cài bằng `when(...)` cho các mock `@MockitoBean`.

## @Import SecurityConfig để test đúng luật đăng nhập của app

Xoá dòng `@Import(SecurityConfig.class)` rồi chạy. Mọi test vẫn xanh, kể cả `answers401WithoutAToken`, nên dòng đó trông như thừa.

Thật ra `@WebMvcTest` không tự nạp các class `@Configuration` của bạn. Khi thấy thư viện bảo mật mà không thấy luật nào, Spring Boot bật luật mặc định, và luật đó cũng đòi đăng nhập ở mọi đường dẫn. Test 401 xanh nhờ luật của Spring Boot, còn luật của bạn chưa hề được chạy.

Để kiểm chứng, hãy tạm bỏ yêu cầu đăng nhập: trong `SecurityConfig`, đổi `.anyRequest().authenticated()` thành `.anyRequest().permitAll()`. Không có `@Import`, test 401 vẫn xanh và không ai biết API đang mở cho tất cả. Có `@Import`, nó đỏ:

```text
[HTTP status code]
expected: 401
 but was: 500
```

Mã là 500 vì request đã tới controller, mà controller không có người dùng nào để đọc.

## Tự làm

1. Viết test `answers404WhenTheExpenseDoesNotExist`. Cài cho mock ném lỗi khi được gọi:

```java
when(expenseService.get(1L, 99L)).thenThrow(new NotFoundException("Expense 99 not found"));
```

2. Gửi `GET /api/expenses/99` với `user(1)`. Kiểm tra mã trả về là `HttpStatus.NOT_FOUND`, và `$.detail` bằng `Expense 99 not found`.
3. Chạy `./mvnw test -Dtest=ExpenseControllerTest`. Phải thấy:

```text
Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
```

4. Làm lại thí nghiệm `permitAll()` ở trên, cả khi có và không có `@Import`. Xong thì đổi về `authenticated()`, chạy lại cho xanh. Nếu quên, API thật sẽ không đòi đăng nhập nữa.

## Tự kiểm tra

::::deep[Vì sao `listsEveryInvalidField` kiểm tra thêm rằng service không bị gọi?]
Mã 400 chỉ nói về câu trả lời. Dòng đó bảo đảm dữ liệu sai bị chặn trước khi tới service, nên không có gì được lưu.
::::

::::deep[Các test này xanh. Có chắc token hết hạn bị từ chối không?]
Không. `jwt()` bỏ qua bước đọc token, còn `JwtDecoder` là mock. Phần đó phải thử bằng token thật, với cả app.
::::

::::deep[Test tạo khoản chi trả về id 7. Số 7 từ đâu ra?]
Từ câu `when(...).thenReturn(...)` cài cho mock. Test này chỉ xem controller có đổi kết quả của service thành mã 201, header `Location` và JSON đúng không.
::::

## Khi phỏng vấn hỏi

:::interview[@WebMvcTest khác @SpringBootTest thế nào?]{level=junior}
**`@WebMvcTest` chỉ khởi động phần web, còn service thì mock. `@SpringBootTest` khởi động cả app.**

Em dùng `@WebMvcTest` để kiểm tra mã trả về, JSON, validation và quyền truy cập, vì nó nhanh. Nó không tự nạp cấu hình bảo mật của mình, nên em phải `@Import`, nếu không là đang test luật mặc định. Vài luồng quan trọng thì em dùng `@SpringBootTest` với database thật.
:::
