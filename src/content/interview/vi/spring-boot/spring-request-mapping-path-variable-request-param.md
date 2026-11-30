---
title: "@RequestMapping khác @GetMapping thế nào? @PathVariable, @RequestParam và @RequestBody dùng khi nào?"
level: junior
access: free
order: 320
subtopic: web-mvc
tags: [spring-mvc, request-mapping, binding]
posts: [thiet-ke-rest-api-spring-boot, spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, spring-mvc-dispatcherservlet-request-flow, bean-validation-request-dto]
---

## Trả lời ngắn

**`@RequestMapping`** là annotation gốc: map URL, HTTP method, header, content type vào method. **`@GetMapping`, `@PostMapping`, `@PutMapping`, `@PatchMapping`, `@DeleteMapping`** là dạng viết tắt đã gắn sẵn method. Dữ liệu từ request vào tham số theo ba nguồn: **`@PathVariable`** lấy từ **đường dẫn**, **`@RequestParam`** lấy từ **query string hoặc form**, **`@RequestBody`** đọc **body** (thường là JSON) thành object.

## 1. Viết controller thế nào cho gọn?

```java
@RestController
@RequestMapping("/api/users")                 // prefix chung ở cấp class
class UserController {
    @GetMapping("/{id}")                       // = @RequestMapping(value="/{id}", method=GET)
    UserResponse get(@PathVariable long id) { ... }
    @PostMapping
    UserResponse create(@Valid @RequestBody CreateUserRequest req) { ... }
}
```

`@RequestMapping` ở cấp class cho prefix; ở cấp method dùng dạng viết tắt cho rõ nghĩa.

## 2. Ba annotation lấy dữ liệu từ đâu?

| Annotation | Nguồn | Ví dụ request | Hay dùng cho |
|---|---|---|---|
| `@PathVariable` | Đường dẫn | `GET /users/10` | Id của tài nguyên |
| `@RequestParam` | Query string, form | `GET /users?keyword=an&page=1` | Lọc, tìm kiếm, phân trang |
| `@RequestBody` | Body | `POST /users` + JSON | Tạo, cập nhật |

## 3. Tham số tuỳ chọn khai báo ra sao?

```java
@GetMapping
List<UserResponse> search(@RequestParam(required = false) String keyword,
                          @RequestParam(defaultValue = "0") int page) { ... }
```

`@RequestParam` mặc định là **bắt buộc**: thiếu thì trả `400`. Dùng `required = false`, `defaultValue` hoặc `Optional<String>`.

## 4. Chuyển đổi kiểu lỗi thì sao?

`GET /users/abc` với `long id` ném `MethodArgumentTypeMismatchException`, Spring trả `400`. Body JSON sai cú pháp ném `HttpMessageNotReadableException`, cũng `400`. Bắt chúng trong `@RestControllerAdvice` để trả lỗi đúng format chung.

## Tóm tắt

- `@RequestMapping` là gốc; `@GetMapping`… là viết tắt theo method.
- Prefix ở cấp class, viết tắt ở cấp method.
- Path: id; query: lọc/phân trang; body: dữ liệu tạo/sửa.
- `@RequestParam` mặc định bắt buộc.

## Câu hỏi nối tiếp

- **Vì sao đôi khi phải ghi `@PathVariable("id")`?** Khi code biên dịch thiếu cờ `-parameters`, Spring không đọc được tên tham số; Spring Boot đã bật sẵn cờ này qua plugin Maven/Gradle.
- **Nhận nhiều query param vào một object?** Bỏ annotation và dùng một class/record làm tham số (data binding), ví dụ `UserFilter filter`.
- **GET có body được không?** HTTP không cấm nhưng nhiều proxy và client bỏ body; lọc phức tạp thì dùng `POST /users/search`.
- **Bẫy:** "Dữ liệu nhạy cảm để trong query string cũng được vì đã có HTTPS." URL vẫn nằm trong access log, lịch sử trình duyệt và header `Referer`.
