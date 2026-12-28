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

`@RestController` là `@Controller` cộng `@ResponseBody`, nên giá trị trả về ghi thẳng vào body. Ở `@Controller`, chuỗi trả về là tên view để render HTML. Post/Redirect/Get: POST xong thì redirect sang GET.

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

## 1. `@ResponseBody` quyết định chuỗi trả về là view hay body

Cùng một dòng `return "orders"`, đặt trong `@Controller` thì Spring đi tìm template tên `orders` và trả trang HTML. Đặt trong `@RestController` thì client nhận đúng chữ `orders` trong body.

API thường trả object, ví dụ `return orderDto`, và Spring chuyển nó thành JSON. App vừa có trang HTML vừa có API thì nên tách hai loại controller, dễ đọc hơn việc gắn `@ResponseBody` lên từng method.

## 2. Redirect tạo request mới, forward ở lại request cũ

Với `redirect:/orders/42`, server trả 302 và trình duyệt tự gọi tiếp URL mới. Thanh địa chỉ đổi, còn attribute của request cũ mất hết. Muốn mang một thông báo sang trang sau thì dùng flash attribute.

Với `forward:/orders/42`, server chuyển tiếp ngay bên trong. Trình duyệt chỉ thấy một request, URL giữ nguyên và attribute vẫn còn. Sau khi ghi dữ liệu, hãy chọn redirect.

## 3. Post/Redirect/Get tránh tạo đơn trùng khi bấm F5

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, RedirectAttributes ra) {
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Đặt hàng thành công");
    return "redirect:/orders/" + id;    // F5 chỉ gửi lại GET
}
```

Nếu method này render luôn trang kết quả, request cuối của trình duyệt vẫn là POST. Khách bấm F5 và đồng ý gửi lại là có đơn thứ hai.

## Câu hỏi nối tiếp

- **REST API tạo xong trả gì?** `201 Created` kèm header `Location`, không redirect.
- **PRG đủ chống trùng chưa?** Chưa. Bấm đúp nút đặt hàng vẫn gửi hai POST, nên server cần idempotency.
- **Bẫy:** Viết `return "redirect:/orders/42"` trong `@RestController` thì không có redirect nào, client nhận nguyên chuỗi đó với mã 200. Ở đó hãy trả `ResponseEntity` có mã 3xx và `Location`.
