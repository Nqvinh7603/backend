---
title: "@RequestMapping khác @GetMapping thế nào? @PathVariable, @RequestParam và @RequestBody dùng khi nào?"
level: junior
access: pro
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
  wrong:
    - "Chỉ nhận `null` khi khai báo `required = false`. Mặc định thiếu tham số là Spring báo lỗi trước khi vào method."
    - "Chuỗi rỗng là khi client gửi `status=` không có giá trị. Ở đây tham số vắng hẳn, nên method không được gọi."
    - "Path và HTTP method vẫn khớp mapping nên không phải `404`. Thiếu tham số bắt buộc là lỗi của request: `400`."
---

## Trả lời ngắn

`@RequestMapping` là annotation gốc; `@GetMapping`, `@PostMapping`… là dạng viết tắt có sẵn HTTP method. Dữ liệu lấy từ đường dẫn (`@PathVariable`), query string (`@RequestParam`) hoặc body JSON (`@RequestBody`).

```mermaid
flowchart TD
  R["PUT /orders/42?notify=true<br/>kèm body JSON"] -->|"đường dẫn"| P["@PathVariable id = 42"]
  R -->|"query string"| Q["@RequestParam notify"]
  R -->|"body"| B["@RequestBody OrderRequest"]
```

**3 ý phải nói:**

1. Path cho id, query cho lọc, body cho dữ liệu.
2. Prefix ở class, viết tắt ở method.
3. `@RequestParam` mặc định bắt buộc.

## 1. Ba phần của `PUT /orders/42?notify=true`

Số `42` chỉ ra đơn nào cần sửa, nên nó nằm trong đường dẫn và vào `@PathVariable`. `notify=true` là tuỳ chọn đi kèm, nằm sau dấu `?`, lấy bằng `@RequestParam`. Nội dung mới của đơn ở trong body, Spring đọc JSON thành object qua `@RequestBody`.

Các endpoint khác cũng chia như vậy. Từ khoá tìm kiếm, bộ lọc và số trang để ở query; dữ liệu tạo mới hay cập nhật để ở body.

## 2. `@RequestMapping` ở class, `@GetMapping` ở method

```java
@RestController
@RequestMapping("/api/users")            // prefix chung
class UserController {
    @GetMapping("/{id}") UserResponse get(@PathVariable long id) { ... }
    @PostMapping UserResponse create(@Valid @RequestBody CreateUserRequest req) { ... }
}
```

Prefix `/api/users` viết một lần ở class, nên hai method thành `GET /api/users/{id}` và `POST /api/users`. Dùng `@RequestMapping` trên method thì nhớ ghi `method = ...`, vì thiếu nó method nhận mọi HTTP method, kể cả `DELETE`.

## 3. Thiếu `@RequestParam` bắt buộc thì trả `400`

Khai báo `@RequestParam String status` mà client gọi `/orders` không kèm `status`, Spring trả `400` trước khi vào method. Tham số nào được phép vắng thì phải nói ra:

```java
@GetMapping
List<UserResponse> search(@RequestParam(required = false) String keyword,
                          @RequestParam(defaultValue = "0") int page) { ... }
```

Ở đây thiếu `keyword` thì nhận `null`, thiếu `page` thì nhận `0`.

## Câu hỏi nối tiếp

- **Sai kiểu, như `/users/abc` với `long id`?** Spring trả `400`.
- **Gom nhiều query param vào một object được không?** Được, dùng một record làm tham số, không cần annotation.
- **Bẫy:** HTTPS mã hoá URL trên đường truyền, nhưng access log của server và lịch sử trình duyệt thường vẫn lưu nguyên URL. Token hay mật khẩu để trong query sẽ nằm lại ở đó.
