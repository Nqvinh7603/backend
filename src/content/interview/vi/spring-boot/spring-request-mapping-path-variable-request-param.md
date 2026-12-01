---
title: "@RequestMapping khác @GetMapping thế nào? @PathVariable, @RequestParam và @RequestBody dùng khi nào?"
level: junior
access: free
order: 320
subtopic: web-mvc
tags: [spring-mvc, request-mapping, binding]
posts: [thiet-ke-rest-api-spring-boot, spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, spring-mvc-dispatcherservlet-request-flow, bean-validation-request-dto]
quiz:
  question: "Endpoint `GET /orders` có tham số `@RequestParam String status`. Client gọi `/orders` mà không có `status`. Kết quả?"
  options:
    - "`400 Bad Request`, vì `@RequestParam` mặc định là bắt buộc"
    - "`status` nhận `null`, method chạy bình thường"
    - "`status` nhận chuỗi rỗng, method chạy bình thường"
    - "`404 Not Found` vì request không khớp mapping"
  answer: 0
  why: "`@RequestParam` mặc định `required = true`, thiếu là 400. Muốn tuỳ chọn thì dùng `required = false`, `defaultValue` hoặc `Optional`."
---

## Trả lời ngắn

**`@RequestMapping`** là annotation gốc; **`@GetMapping`, `@PostMapping`…** là dạng viết tắt đã gắn sẵn HTTP method. Dữ liệu vào tham số từ ba nguồn: **`@PathVariable`** (đường dẫn), **`@RequestParam`** (query string, form), **`@RequestBody`** (body JSON).

```mermaid
flowchart TD
  R["PUT /orders/42?notify=true<br/>kèm body JSON"] -->|"đường dẫn"| P["@PathVariable id = 42"]
  R -->|"query string"| Q["@RequestParam notify"]
  R -->|"body"| B["@RequestBody OrderRequest"]
```

**3 ý phải nói:**

1. **`@RequestMapping`** là gốc (URL, method, header, content type); prefix đặt ở cấp class, **viết tắt** ở cấp method.
2. **Path** cho id, **query** cho lọc/phân trang, **body** cho dữ liệu tạo/sửa.
3. **`@RequestParam` mặc định bắt buộc** (thiếu trả `400`): dùng `required = false`, `defaultValue` hoặc `Optional`.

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

## Câu hỏi nối tiếp

- **Vì sao đôi khi phải ghi `@PathVariable("id")`?** Khi code biên dịch thiếu cờ `-parameters`, Spring không đọc được tên tham số; Spring Boot đã bật sẵn cờ này qua plugin Maven/Gradle.
- **Nhận nhiều query param vào một object?** Bỏ annotation và dùng một class/record làm tham số (data binding), ví dụ `UserFilter filter`.
- **GET có body được không?** HTTP không cấm nhưng nhiều proxy và client bỏ body; lọc phức tạp thì dùng `POST /users/search`.
- **Bẫy:** "Dữ liệu nhạy cảm để trong query string cũng được vì đã có HTTPS." URL vẫn nằm trong access log, lịch sử trình duyệt và header `Referer`.
