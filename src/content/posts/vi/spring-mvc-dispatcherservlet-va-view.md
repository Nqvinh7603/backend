---
title: "Spring MVC: đường đi của một request qua DispatcherServlet, và khi nào còn cần view"
description: "Mọi request vào Spring MVC đi qua cùng một điểm: filter, DispatcherServlet, HandlerMapping, HandlerAdapter, argument resolver, rồi HttpMessageConverter ra JSON hoặc ViewResolver ra HTML. Biết lỗi 404, 405, 400, 403 sinh ở bước nào, vì sao @EnableWebMvc tắt auto-config của Boot, khi nào còn render ở server (Thymeleaf, JSP, PRG) và bẫy \"//\" với Spring Security, có thí nghiệm chạy thật."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [spring-mvc, dispatcherservlet, thymeleaf, jsp, server-side-rendering]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: **1. DispatcherServlet và view** · [2. Giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) · [3. Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification)

:::summary
```mermaid
flowchart LR
  R["Request"] --> F["Filter<br/>401 / 403"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>404 / 405"]
  M --> A["Argument resolver<br/>400"]
  A --> C["Controller"]
  C --> J["JSON hoặc tên view"]
```

- Mọi request vào **DispatcherServlet**: `HandlerMapping` tìm handler, `HandlerAdapter` gọi controller, kết quả thành JSON hoặc HTML.
- Bảng URL → method dựng **một lần lúc khởi động**; trùng mapping thì app không khởi động.
- Mỗi bước có mã lỗi riêng: filter 401/403, mapping 404/405, binding 400, converter 406/415.
- `@RestController` ghi object thành JSON; `@Controller` trả **tên view**, chỉ cần khi render HTML ở server.
- Trong Spring Boot **đừng thêm `@EnableWebMvc`**: auto-config MVC tắt, file tĩnh trả 404.

**Đọc tiếp nếu:** bạn gặp 404 hay 405 khó hiểu, hoặc phải giữ một trang quản trị Thymeleaf/JSP cũ.
:::

::::sheet
### MVC trong Spring
**Controller** nhận request và chọn view; **Model** là gói dữ liệu đưa cho view, không phải bảng database; **View** sinh HTML từ model.

| Thành phần | Việc |
| --- | --- |
| Controller | Đọc tham số, gọi service, chọn view |
| Model | Map tên → giá trị cho view |
| View | Template sinh HTML |

### Đường đi của một request
Filter (có Spring Security) chạy trước, rồi **DispatcherServlet** điều phối. Bảng URL → method dựng **một lần lúc khởi động**, mỗi request chỉ tra bảng.

```mermaid
flowchart TD
  A["Filter, Spring Security"] --> B["DispatcherServlet"]
  B --> C["HandlerMapping: URL ra handler"]
  C --> D["HandlerAdapter gọi controller"]
  D --> E{"Kiểu trả về?"}
  E -->|"tên view"| F["ViewResolver, render HTML"]
  E -->|"@ResponseBody"| G["HttpMessageConverter ra JSON"]
```

### Controller hay RestController
`@Controller` trả **tên view** để render HTML ở server; `@RestController` = `@Controller` + `@ResponseBody`, ghi object thành **JSON**.

```java
@GetMapping("/products")
String list(Pageable p, Model model) {
  model.addAttribute("page",
      service.search(p));
  return "products/list";  // tên view
}
```

### Redirect, forward và PRG
`forward:` chuyển trong server, trình duyệt không biết; `redirect:` trả 302 để trình duyệt GET mới. Sau POST thành công luôn redirect: **PRG**.

- F5 sau PRG chỉ gửi lại GET, không gửi lại form
- Form lỗi: không redirect, trả lại view giữ dữ liệu
- Flash attribute sống qua đúng một redirect
- Xoá, sửa bằng POST có CSRF, không bằng link GET

### Thymeleaf, JSP và file tĩnh
Với Boot chọn **Thymeleaf**: chạy trong jar, cấu hình sẵn. JSP chỉ chạy khi đóng gói **war**. File trong `static/` được phục vụ sẵn.

| | Thymeleaf | JSP |
| --- | --- | --- |
| Đóng gói | jar hay war | chỉ war |
| Render | thẳng vào response | forward tới servlet JSP |
| Mở bằng trình duyệt | HTML hợp lệ | toàn tag `<c:...>` |

### Ghi nhớ
- DispatcherServlet là lễ tân: tra sổ, chuyển việc, trả kết quả.
- Trong Boot đừng thêm `@EnableWebMvc`, chỉ `implements WebMvcConfigurer`.
- Tên view không bắt đầu bằng `/`.
- Security 6 kiểm cả FORWARD: cho phép `dispatcherTypeMatchers(FORWARD, ERROR)`.
### Điểm phỏng vấn
- `redirect:` và `forward:`? → Trình duyệt gửi request mới so với chuyển trong server.
- PRG giải quyết gì? → F5 sau POST không gửi lại form.
- Vì sao tránh `@EnableWebMvc` trong Boot? → Tắt auto-config MVC, file tĩnh trả 404.
### Lỗi thường gặp
- Tên view `"/auth/login"`: JSP bị firewall chặn `//`, Thymeleaf lỗi 500 trong jar.
- JSP đóng gói jar: chạy trong IDE được, deploy thì hỏng.
- Nhầm Model của MVC với entity trong database.
::::

## 1. Vấn đề

Một PR thêm `@EnableWebMvc` vào `WebConfig` "để cấu hình CORS cho gọn". Test xanh. Sau deploy, `GET /css/app.css` từ **200 thành 404**, trang quản trị mất style, các property `spring.mvc.*` thôi có tác dụng.

## 2. Ý chính

Web framework nào cũng có một **front controller**: một điểm vào nhận mọi request, tra bảng route, dựng tham số, gọi handler, rồi đổi kết quả thành response. Lỗi sinh ở bước nào thì mang mã của bước đó.

| Bước | Hỏng thì | Mã |
| --- | --- | --- |
| Filter (Spring Security) | chưa đăng nhập, thiếu quyền, thiếu CSRF | 401, 403 |
| HandlerMapping | không có route; có route nhưng sai method | 404, 405 |
| Argument resolver | JSON hỏng, sai kiểu, `@Valid` không qua | 400 |
| Message converter | client đòi kiểu không hỗ trợ; gửi kiểu không đọc được | 406, 415 |
| Controller, service | exception chưa bắt | 500 (hoặc mã từ `@ControllerAdvice`) |

### 2.1 Đặt việc ở tầng nào, render kiểu gì?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `@RestController` + SPA/mobile | nhiều client, UI nhiều tương tác | trang quản trị nhỏ, một đội backend |
| `@Controller` + Thymeleaf | trang quản trị, shop nhỏ, không có đội frontend | API cho mobile, đối tác |
| `implements WebMvcConfigurer` | thêm CORS, interceptor, resource handler | |
| `@EnableWebMvc` | Spring không có Boot, tự cấu hình hết | ứng dụng Spring Boot |
| Filter | log, trace id, xác thực cho mọi request | cần biết controller nào xử lý |
| `HandlerInterceptor` | cần handler đã chọn (đo theo endpoint) | thay thế Spring Security |

### 2.2 View: những gì hay sai?

- Controller trả **tên logic** (`"admin/users/list"`), ViewResolver ghép prefix, suffix. Tên view **không có `/` đầu**.
- Sau POST thay đổi dữ liệu luôn `redirect:` (**Post/Redirect/Get**). Form lỗi thì trả lại view, không redirect.
- Xoá, sửa không bao giờ qua GET: CSRF không kiểm GET.
- **JSP chỉ chạy khi đóng gói war**; dự án mới dùng Thymeleaf.

## 3. Trong Java

```java
@RestController                                   // = @Controller + @ResponseBody
@RequestMapping("/api/products")
class ProductApi {
    @GetMapping
    Page<ProductDto> list(Pageable pageable) { return service.search(pageable); } // -> JSON
}

@Controller
@RequestMapping("/admin/users")
class AdminUserController {
    @PostMapping("/{id}/delete")                   // POST, không phải GET
    String delete(@PathVariable Long id, RedirectAttributes ra) {
        users.deleteById(id);
        ra.addFlashAttribute("message", "Đã xoá"); // sống qua đúng một redirect
        return "redirect:/admin/users";            // 302 -> GET /admin/users
    }
}
// GET /admin/users/7/delete -> 405; POST thiếu CSRF -> 403
```

Ngôn ngữ khác: Express có middleware rồi router; Go có `http.ServeMux` và middleware bọc handler; NestJS có controller, interceptor, exception filter.

::::deep[Bẫy "//" với JSP và Spring Security 6+]
Tên view `"/auth/login"` + prefix `/WEB-INF/view/` thành `/WEB-INF/view//auth/login.jsp`. JSP render bằng một lần **forward** nội bộ, và từ Security 6 `authorizeHttpRequests` kiểm cả FORWARD và ERROR.

- Forward không được permit: trang đăng nhập bị redirect vòng vòng.
- Đã permit nhưng tên có `/` đầu: `StrictHttpFirewall` thấy `//` và trả **400**.

```java
http.authorizeHttpRequests(a -> a
    .dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()
    .requestMatchers("/", "/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

Cộng đổi tên view thành `"auth/login"`.
::::

## 4. Làm việc với AI

**Giao cho AI:** controller và DTO theo quy ước repo, test MockMvc cho từng mã 400/404/405, dịch JSP sang Thymeleaf.

**Tự kiểm trong code AI viết:**

- [ ] Không có `@EnableWebMvc` trong app Boot: `grep -r EnableWebMvc src/`.
- [ ] Không tự khai báo bean `ViewResolver` khi Boot đã có.
- [ ] Tên view không bắt đầu bằng `/`.
- [ ] Sau POST là `redirect:`; xoá, sửa không đi qua GET.
- [ ] CI có smoke test chạy đúng file jar và gọi một file tĩnh.

## 5. Bài tập

### Bài 1: "Đã permit trang login"

App JSP + Spring Security 6, trang đăng nhập redirect vòng vòng. AI sửa và ghi "đã permit trang login":

```java
@GetMapping("/login") String login() { return "/auth/login"; }

http.authorizeHttpRequests(a -> a
    .requestMatchers("/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

Còn lỗi không? Sửa thế nào?

::::deep[Lời giải Bài 1]
Còn hai lỗi. Lần **forward** tới `/WEB-INF/view/...login.jsp` không khớp `/login`, rơi vào `anyRequest().authenticated()`: vòng lặp. Thêm `dispatcherTypeMatchers(FORWARD, ERROR).permitAll()`.

Sau đó tên `"/auth/login"` tạo `//`, firewall trả 400. Đổi thành `"auth/login"`. Test: MockMvc `get("/login")` mong `isOk()` và `forwardedUrl("/WEB-INF/view/auth/login.jsp")`, cộng smoke test trên war thật.
::::

### Bài 2: Trang quản trị cho 5 người

Cần trang quản trị nội bộ: danh sách đơn, sửa trạng thái. Đội có 2 backend, không có frontend. AI đưa (A) `@Controller` + Thymeleaf trong service hiện có; (B) SPA React mới gọi REST API. Chọn và nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **A**: một codebase, một lần deploy, bảo mật bằng session cookie + CSRF token Thymeleaf tự chèn, không cần CORS hay lưu token.

Đổi sang **B** khi có app mobile hoặc đối tác cần cùng API, UI nhiều tương tác (kéo thả, realtime), hoặc có đội frontend riêng.
::::

## Tóm tắt

- Filter → DispatcherServlet → HandlerMapping → HandlerAdapter → controller → JSON hoặc view.
- 401/403 ở filter, 404/405 ở mapping, 400 ở binding, 406/415 ở converter.
- App Boot: `WebMvcConfigurer`, không `@EnableWebMvc`.
- Sau POST thì redirect; xoá bằng POST.
- JSP cần war; dự án mới dùng Thymeleaf.

Đọc thêm: [Giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| front controller | /frʌnt kənˈtroʊ.lɚ/ | bộ điều phối chung | "DispatcherServlet is a front controller: every request goes through it." |
| handler mapping | /ˈhænd.lɚ ˈmæp.ɪŋ/ | ánh xạ URL ra handler | "The handler mapping is built once at startup." |
| argument resolver | /ˈɑːrɡ.jə.mənt rɪˈzɑːl.vɚ/ | bộ dựng tham số | "An argument resolver turns page and size into a Pageable." |
| view resolver | /vjuː rɪˈzɑːl.vɚ/ | bộ tìm view | "The view resolver adds the prefix and suffix to the logical view name." |
| logical view name | /ˈlɑː.dʒɪ.kəl vjuː neɪm/ | tên view logic | "Controllers return a logical view name, not a file path." |
| server-side rendering | /ˈsɝː.vɚ saɪd ˈren.dɚ.ɪŋ/ | render ở server | "For an internal admin tool, server-side rendering is simpler." |
| flash attribute | /flæʃ ˈæt.rɪ.bjuːt/ | dữ liệu sống qua một redirect | "I pass the success message as a flash attribute." |
| Post/Redirect/Get | /poʊst ˌriː.dəˈrekt ɡet/ | mẫu PRG | "Post/Redirect/Get stops the browser from resubmitting the form." |
| dispatcher type | /dɪˈspætʃ.ɚ taɪp/ | loại dispatch (REQUEST, FORWARD, ERROR) | "Spring Security 6 authorizes every dispatcher type." |
| auto-configuration | /ˌɔː.t̬oʊ kənˌfɪɡ.jəˈreɪ.ʃən/ | cấu hình tự động | "@EnableWebMvc switches off Boot's MVC auto-configuration." |
