---
title: "@Controller và @RestController khác nhau thế nào? redirect, forward và Post/Redirect/Get là gì?"
level: junior
access: pro
order: 310
subtopic: web-mvc
tags: [spring-mvc, controller, redirect]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-dispatcherservlet-request-flow, servlet-filter-vs-handlerinterceptor]
quiz:
  question: "App có Thymeleaf. Một method trong `@Controller` (không có `@ResponseBody`) trả chuỗi `orders`. Client nhận được gì?"
  options:
    - "Body là chữ orders dạng `text/plain`"
    - "Body là JSON chứa giá trị orders"
    - "Trang HTML render từ view tên `orders`"
    - "Lỗi 500 vì `@Controller` không được trả `String`"
  answer: 2
  why: "Với `@Controller`, chuỗi trả về là tên view để view resolver render. Muốn ghi thẳng vào body thì cần `@ResponseBody`, tức là dùng `@RestController`."
  wrong:
    - "Chuỗi chỉ được ghi thẳng vào body khi có `@ResponseBody`. Không có thì nó là tên view."
    - "Ghi JSON vào body cũng cần `@ResponseBody` hoặc `@RestController`. Ở đây chuỗi được đưa cho view resolver."
    - "`String` là kiểu trả về hợp lệ và rất phổ biến của `@Controller`: nó chính là tên view."
---

## Trả lời ngắn

**`@RestController` = `@Controller` + `@ResponseBody`**: giá trị trả về ghi thẳng vào body (JSON). Với `@Controller`, chuỗi trả về là **tên view** để render HTML. **Post/Redirect/Get**: POST xong thì redirect sang GET.

```mermaid
flowchart TD
  C["@Controller"] -->|"trả chuỗi"| V["Tên view, render template"]
  R["@RestController"] -->|"@ResponseBody"| J["JSON ghi vào body"]
  P["POST form"] -->|"redirect: 302"| G["GET trang kết quả<br/>F5 chỉ GET lại"]
```




**3 ý phải nói:**

1. `@RestController` trả dữ liệu, `@Controller` trả tên view.
2. Redirect: 2 request; forward: 1 request.
3. PRG chặn gửi lại form khi F5.

## 1. Hai annotation khác nhau ở đâu?

Giống nhà hàng: `@Controller` bày món ra đĩa trang trí (HTML), `@RestController` đóng hộp mang đi (JSON).

- **`@Controller`**: `return "orders/list"` → tìm template và render HTML.
- **`@RestController`**: `return orderDto` → chuyển object thành JSON.

## 2. Redirect khác forward thế nào?

| | `redirect:/orders/42` | `forward:/orders/42` |
|---|---|---|
| Số request | 2 | 1 |
| URL trên trình duyệt | Đổi | Giữ nguyên |
| Dữ liệu request | Mất (dùng flash attribute) | Còn |

## 3. PRG viết thế nào?

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, RedirectAttributes ra) {
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Đặt hàng thành công");
    return "redirect:/orders/" + id;    // F5 chỉ gửi lại GET
}
```

Không có PRG, F5 trang kết quả gửi lại POST và có thể **tạo đơn trùng**.

## Câu hỏi nối tiếp

- **REST API tạo xong trả gì?** `201 Created` kèm `Location`, không redirect.
- **PRG đủ chống trùng chưa?** Chưa; double click vẫn gửi hai POST, cần idempotency ở server.
- **Bẫy:** "Redirect và forward chỉ khác URL." Khác cả số request và vòng đời dữ liệu.
