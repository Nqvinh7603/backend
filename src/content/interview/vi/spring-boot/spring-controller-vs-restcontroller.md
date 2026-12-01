---
title: "@Controller và @RestController khác nhau thế nào? redirect, forward và Post/Redirect/Get là gì?"
level: junior
access: free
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
---

## Trả lời ngắn

**`@RestController` = `@Controller` + `@ResponseBody`**: giá trị trả về ghi thẳng vào body (JSON); với `@Controller`, chuỗi trả về là **tên view**. **Post/Redirect/Get** là POST xong thì redirect sang GET, để F5 không gửi lại form.

```mermaid
flowchart TD
  C["@Controller"] -->|"trả chuỗi"| V["Tên view, render template"]
  R["@RestController"] -->|"@ResponseBody"| J["JSON ghi vào body"]
  P["POST form"] -->|"redirect: 302"| G["GET trang kết quả<br/>F5 chỉ GET lại"]
```

**3 ý phải nói:**

1. **`@RestController`** trả dữ liệu; **`@Controller`** trả tên view (Thymeleaf, JSP).
2. **`redirect:`**: 2 request, URL đổi; **`forward:`**: 1 request nội bộ, URL giữ nguyên.
3. **PRG** chặn gửi lại form khi F5; REST API trả **`201 Created` + `Location`**, không redirect.

## 1. Hai annotation khác nhau ở đâu?

- **`@Controller`**: `return "orders/list"` → `ViewResolver` tìm template và render HTML.
- **`@RestController`**: `return orderDto` → `HttpMessageConverter` chuyển object thành JSON.
- Cần điều khiển status và header thì trả **`ResponseEntity`**.

## 2. redirect khác forward thế nào?

| Tiêu chí | `redirect:/orders/42` | `forward:/orders/42` |
|---|---|---|
| Số request | 2 (trình duyệt gọi lại) | 1 |
| URL trên trình duyệt | Đổi | Giữ nguyên |
| Dữ liệu request | Mất; dùng flash attribute | Còn nguyên |
| Ra ngoài domain | Được | Không |

## 3. PRG viết thế nào?

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, BindingResult br, RedirectAttributes ra) {
    if (br.hasErrors()) return "orders/new";        // render lại form, không redirect
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Đặt hàng thành công");
    return "redirect:/orders/" + id;                // F5 chỉ gửi lại GET
}
```

Không có PRG, F5 trang kết quả làm trình duyệt gửi lại POST và có thể **tạo đơn trùng**. PRG giảm rủi ro ở UI; chống trùng thật vẫn cần idempotency key hoặc unique constraint.

## 4. Một app vừa có trang web vừa có API thì tổ chức sao?

- Tách prefix: `/api/**` dùng `@RestController`, còn lại `@Controller`; chung tầng service.
- Hai `@ControllerAdvice` (giới hạn bằng `basePackages`/`annotations`): một trả trang lỗi, một trả JSON.
- Hai `SecurityFilterChain`: session + CSRF cho web, JWT stateless cho API.

## Câu hỏi nối tiếp

- **Flash attribute sống bao lâu?** Lưu tạm trong session, xoá sau request kế tiếp.
- **REST API tạo xong trả gì?** `201 Created` kèm header `Location`.
- **PRG đủ chống trùng chưa?** Chưa: double click hay retry mạng vẫn gửi hai POST; cần idempotency ở server.
- **Một method trong `@Controller` muốn trả JSON?** Đánh `@ResponseBody` lên riêng method đó; các method khác vẫn trả tên view.
- **Bẫy:** "redirect và forward chỉ khác URL." Khác cả số request, vòng đời dữ liệu và lịch sử trình duyệt.
