---
title: Test API
goal: Tự động kiểm tra mã trả về, JSON và luật đăng nhập của controller, không cần bật server.
minutes: 40
---

Unit test gọi thẳng `service.create(...)`. Nó không biết JSON có đọc được không, số tiền -5 có bị trả 400 không, người chưa đăng nhập có bị chặn không. Những việc đó nằm trong các annotation, và chỉ Spring mới đọc annotation.

## Nói dễ hiểu

**Test lát cắt** (slice test) khởi động một phần của Spring rồi gửi request giả vào phần đó. Hôm nay ta lấy lát web: controller thật, còn service là mock.

`@WebMvcTest(ExpenseController.class)` chọn lát này:

| Có trong lát web | Không có |
| --- | --- |
| `ExpenseController` | `ExpenseService`, repository, database |
| `ApiExceptionHandler` | Class `@Configuration` của bạn, như `SecurityConfig` |
| Đọc và ghi JSON, `@Valid` | Tomcat, cổng 8080 |
| Luật đăng nhập **mặc định** của Spring Boot | Luật đăng nhập **của bạn** |

Nhớ dòng cuối. Nó là cái bẫy của bài này.

## Viết thử

**Bước 1.** Thêm vào `pom.xml` thư viện để giả làm người đã đăng nhập, rồi tải lại Maven:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security-oauth2-resource-server-test</artifactId>
    <scope>test</scope>
</dependency>
```

`test` nghĩa là chỉ dùng khi chạy test, không đi vào app.

**Bước 2.** Tạo `ExpenseControllerTest.java` cạnh `ExpenseServiceTest`:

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

Phần test của Spring đọc các nhãn này trước khi chạy test đầu tiên:

- `@WebMvcTest`: tạo bộ bean chỉ cho lát web.
- `@Import(SecurityConfig.class)`: thêm class này vào, vì lát web không tự lấy.
- `@Autowired`: đặt bean có kiểu này vào trường. `MockMvcTester` là thứ gửi request giả.
- `@MockitoBean`: tạo mock và cho nó làm bean, để controller có service mà nhận.

Trong các hàm:

- `eq(1L)` là "đúng số 1", `any()` là "gì cũng được".
- `with(user(1))`: request này của người số 1. `jwt()` đặt sẵn người dùng, **không** kiểm tra chữ ký hay hạn của token nào.
- `isLenientlyEqualTo`: chỉ so các trường bạn ghi ra, trường thừa được bỏ qua.
- `$.errors[*].field`: lấy `field` của mọi phần tử trong mảng `errors`.

## Bên trong máy

```mermaid
flowchart LR
    A["Test"] -->|"request giả"| B["Các filter bảo mật"]
    B -->|"được vào"| C["DispatcherServlet"]
    C -->|"JSON hợp lệ"| D["ExpenseController"]
    D --> E["ExpenseService giả"]
    B -->|"401"| A
    C -->|"400"| A
```

`MockMvcTester` không mở cổng nào. Nó tạo object request trong bộ nhớ rồi gọi thẳng dãy filter và `DispatcherServlet`, đúng những object chạy trong app thật. Vì vậy annotation, JSON và xử lý lỗi đều được kiểm tra thật. Chỉ Tomcat và mạng là vắng mặt.

Bộ bean được tạo một lần và dùng chung cho các test trong class. Sau mỗi test, Spring xoá lời dặn của các mock `@MockitoBean`.

## Chỗ hay sai

**Quên `@Import(SecurityConfig.class)`.** Xoá dòng đó rồi chạy: vẫn xanh hết. Spring Boot thấy thư viện bảo mật thì tự bật luật mặc định, và luật đó cũng đòi đăng nhập ở mọi đường dẫn. Test 401 xanh nhờ luật của Spring Boot, không nhờ luật của bạn.

Muốn thấy tận mắt, đổi `.anyRequest().authenticated()` trong `SecurityConfig` thành `.anyRequest().permitAll()`, tức là mở cửa cho mọi người:

| | Test 401 |
| --- | --- |
| Không có `@Import` | Xanh, không ai biết cửa đang mở |
| Có `@Import` | Đỏ |

```text
[HTTP status code]
expected: 401
 but was: 500
```

Ra 500 vì request lọt tới controller, mà controller không có người dùng nào để đọc.

**Thiếu `@MockitoBean`.** Mọi test đỏ với một thông báo rất dài. Tìm chữ `No qualifying bean`:

```text
No qualifying bean of type 'com.example.expenses.expense.ExpenseService' available
```

Controller cần một `ExpenseService` mà lát web không có. Code cũ trên mạng ghi `@MockBean`. Spring Boot 4 đã bỏ nhãn đó.

## Tự làm

1. Viết test `answers404WhenTheExpenseDoesNotExist`. Dặn mock:

```java
when(expenseService.get(1L, 99L)).thenThrow(new NotFoundException("Expense 99 not found"));
```

2. Gửi `GET /api/expenses/99` với `user(1)`. Mong `HttpStatus.NOT_FOUND`, và `$.detail` bằng `Expense 99 not found`.
3. Chạy `./mvnw test -Dtest=ExpenseControllerTest`. Phải thấy:

```text
Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
```

4. Làm thí nghiệm `permitAll()` ở trên, cả khi có và không có `@Import`. Xong thì **trả `authenticated()` về**, chạy lại cho xanh.

## Tự kiểm tra

::::deep[Vì sao `listsEveryInvalidField` kiểm tra thêm rằng service không bị gọi?]
Mã 400 chỉ nói về câu trả lời. Dòng đó bảo đảm dữ liệu sai bị chặn trước khi tới service, nên không có gì được lưu.
::::

::::deep[Các test này xanh. Có chắc token hết hạn bị từ chối không?]
Không. `jwt()` bỏ qua bước đọc token, còn `JwtDecoder` là mock. Phần đó phải thử bằng token thật, với cả app.
::::

::::deep[Test tạo khoản chi trả về id 7. Số 7 từ đâu ra?]
Từ lời dặn mock. Test này chỉ xem controller có đổi kết quả của service thành mã 201, header `Location` và JSON đúng không.
::::

## Khi phỏng vấn hỏi

:::interview[@WebMvcTest khác @SpringBootTest thế nào?]{level=junior}
**`@WebMvcTest` chỉ khởi động lớp web, còn service thì mock. `@SpringBootTest` khởi động cả app.**

Em dùng `@WebMvcTest` để kiểm tra mã trả về, JSON, validation và quyền truy cập, vì nó nhanh. Nó không tự nạp cấu hình bảo mật của mình, nên em phải `@Import`, nếu không là đang test luật mặc định. Vài luồng quan trọng thì em dùng `@SpringBootTest` với database thật.
:::
