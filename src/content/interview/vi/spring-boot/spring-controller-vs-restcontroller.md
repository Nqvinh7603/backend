---
title: "@Controller và @RestController khác nhau thế nào? redirect, forward và Post/Redirect/Get là gì?"
level: junior
access: free
order: 140
tags: [spring-mvc, controller, redirect]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-dispatcherservlet-request-flow, servlet-filter-vs-handlerinterceptor]
---

## Trả lời ngắn

`@RestController` = `@Controller` + `@ResponseBody`: giá trị trả về được `HttpMessageConverter` ghi thẳng vào body (thường là JSON). Với `@Controller`, chuỗi trả về là tên view để `ViewResolver` render template (Thymeleaf, JSP). `redirect:` trả 302 để trình duyệt gửi request mới tới URL khác; `forward:` chuyển xử lý nội bộ trên server, URL không đổi. Post/Redirect/Get là sau khi POST form thành công thì redirect sang một trang GET, tránh việc F5 gửi lại form.

## Giải thích sâu

| | `redirect:/orders/42` | `forward:/orders/42` |
|---|---|---|
| Số request | 2 (trình duyệt gọi lại) | 1 |
| URL trên trình duyệt | Đổi | Giữ nguyên |
| Dữ liệu request | Mất, dùng `RedirectAttributes`/flash attribute | Còn nguyên |
| Đi ra ngoài domain | Được | Không |

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, BindingResult br, RedirectAttributes ra) {
    if (br.hasErrors()) return "orders/new";          // render lại form, không redirect
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Đặt hàng thành công");
    return "redirect:/orders/" + id;                  // PRG
}
```

Không có PRG, người dùng F5 trang kết quả sẽ khiến trình duyệt gửi lại POST và có thể tạo đơn trùng. PRG giảm rủi ro ở UI, nhưng chống trùng thật sự vẫn cần idempotency key hoặc unique constraint ở server.

Khi một ứng dụng vừa có trang SSR vừa có REST API cho mobile: tách theo prefix (`/api/**` dùng `@RestController`, còn lại `@Controller`), dùng chung tầng service, có hai `@ControllerAdvice` riêng (một trả trang lỗi, một trả JSON qua `basePackages`/`annotations`), và hai `SecurityFilterChain`: session + CSRF cho web, JWT stateless cho API.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: `ResponseEntity` dùng khi cần điều khiển status code và header.
- REST API thì trả `201 Created` kèm header `Location` thay vì redirect.
- Ý ghi điểm: flash attribute được lưu tạm trong session và xoá sau request kế tiếp.
- **Hiểu lầm thường gặp:** "redirect và forward chỉ khác URL". Khác cả số request, vòng đời dữ liệu, và việc trình duyệt có lưu lịch sử hay không.
