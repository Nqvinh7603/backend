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

**`@RequestMapping`** là annotation gốc; **`@GetMapping`, `@PostMapping`…** là dạng viết tắt có sẵn HTTP method. Dữ liệu vào từ ba nguồn: **`@PathVariable`** (đường dẫn), **`@RequestParam`** (query), **`@RequestBody`** (body JSON).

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

## 1. Viết controller thế nào cho gọn?

Giống địa chỉ gửi thư: số nhà (path), ghi chú "giao giờ hành chính" (query), và món hàng trong thùng (body).

```java
@RestController
@RequestMapping("/api/users")            // prefix chung
class UserController {
    @GetMapping("/{id}") UserResponse get(@PathVariable long id) { ... }
    @PostMapping UserResponse create(@Valid @RequestBody CreateUserRequest req) { ... }
}
```

## 2. Ba annotation lấy dữ liệu từ đâu?

| Annotation | Ví dụ request | Hay dùng cho |
|---|---|---|
| `@PathVariable` | `GET /users/10` | Id |
| `@RequestParam` | `GET /users?keyword=an&page=1` | Lọc, phân trang |
| `@RequestBody` | `POST /users` + JSON | Tạo, sửa |

## 3. Tham số tuỳ chọn khai báo ra sao?

`@RequestParam` mặc định **bắt buộc**: thiếu thì trả **`400`**.

```java
@GetMapping
List<UserResponse> search(@RequestParam(required = false) String keyword,
                          @RequestParam(defaultValue = "0") int page) { ... }
```

## Câu hỏi nối tiếp

- **Sai kiểu (`/users/abc` với `long id`)?** Spring trả `400`.
- **Nhiều query param vào một object?** Dùng một record làm tham số, không cần annotation.
- **Bẫy:** "Dữ liệu nhạy cảm để trong query cũng được vì có HTTPS." URL vẫn nằm trong log và lịch sử trình duyệt.
