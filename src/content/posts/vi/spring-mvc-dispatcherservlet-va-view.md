---
title: "Spring MVC: đường đi của một request qua DispatcherServlet, và khi nào còn cần view"
description: "Một dòng @EnableWebMvc thêm vào cho gọn, deploy xong thì trang quản trị mất CSS. Đi theo một request từ filter tới JSON hay HTML để biết 404, 405, 400, 403 sinh ra ở đâu, và khi nào render ở server vẫn là lựa chọn tốt."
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
Mọi request vào Spring MVC đi qua cùng một chỗ là `DispatcherServlet`, và mỗi chặng trên đường có mã lỗi riêng, nên nhìn mã là khoanh được chỗ hỏng. Trong app Spring Boot đừng thêm `@EnableWebMvc`, vì nó tắt phần cấu hình sẵn, kể cả việc phục vụ file tĩnh. Trang quản trị nhỏ thì render HTML ở server bằng Thymeleaf vẫn đỡ việc hơn dựng một app frontend riêng.
:::

::::sheet
### Controller, Model và View trong Spring MVC
Controller nhận request và chọn view. Model là dữ liệu đưa cho view, khác với bảng trong database.

| Thành phần | Việc |
| --- | --- |
| Controller | Đọc tham số, gọi service, chọn view |
| Model | Map tên → giá trị cho view |
| View | Template sinh HTML |

### Request đi qua DispatcherServlet
Các filter, gồm cả Spring Security, chạy trước rồi request mới tới **DispatcherServlet**. Bảng URL được dựng một lần lúc khởi động, mỗi request chỉ tra bảng.

```mermaid
flowchart TD
  A["Filter, Spring Security"] --> B["DispatcherServlet"]
  B --> C["HandlerMapping: URL ra handler"]
  C --> D["HandlerAdapter gọi controller"]
  D --> E{"Kiểu trả về?"}
  E -->|"tên view"| F["ViewResolver, render HTML"]
  E -->|"@ResponseBody"| G["HttpMessageConverter ra JSON"]
```

### @Controller khác @RestController
`@Controller` trả tên view để server render HTML. `@RestController` gộp `@Controller` với `@ResponseBody` nên ghi object thành JSON.

```java
@GetMapping("/products")
String list(Pageable p, Model model) {
  model.addAttribute("page",
      service.search(p));
  return "products/list";  // tên view
}
```

### Redirect, forward và Post/Redirect/Get
`forward:` chuyển tiếp trong server nên trình duyệt không biết. `redirect:` trả 302 để trình duyệt gửi GET mới. Redirect sau khi POST thành công gọi là **PRG**.

- Bấm F5 sau PRG chỉ gửi lại GET, không gửi lại form.
- Form nhập sai thì trả lại view kèm dữ liệu đã nhập, không redirect.
- Flash attribute chỉ tồn tại qua đúng một lần redirect.
- Xoá và sửa bằng POST có CSRF token, không dùng link GET.

### Thymeleaf, JSP và file tĩnh trong Spring Boot
Với Spring Boot nên chọn Thymeleaf vì nó chạy được trong jar. JSP chỉ chạy khi đóng gói war. Boot tự phục vụ file trong `static/`.

| | Thymeleaf | JSP |
| --- | --- | --- |
| Đóng gói | jar hay war | chỉ war |
| Render | thẳng vào response | forward tới servlet JSP |
| Mở bằng trình duyệt | HTML hợp lệ | toàn tag `<c:...>` |

### Ghi nhớ
- `DispatcherServlet` nhận mọi request và gọi đúng method xử lý.
- Trong Boot chỉ cần `implements WebMvcConfigurer`, đừng thêm `@EnableWebMvc`.
- Tên view không bắt đầu bằng `/`.
- Từ Security 6, forward cũng bị kiểm quyền nên cần cho phép `dispatcherTypeMatchers(FORWARD, ERROR)`.
### Điểm phỏng vấn
- `redirect:` khác `forward:` thế nào? → Redirect làm trình duyệt gửi request mới, forward chuyển tiếp trong server.
- PRG giải quyết việc gì? → Bấm F5 sau khi POST không gửi lại form.
- Vì sao tránh `@EnableWebMvc` trong Boot? → Nó tắt auto-configuration của MVC, file tĩnh trả 404.
### Lỗi thường gặp
- Đặt tên view `"/auth/login"` làm JSP bị firewall chặn vì có `//`, còn Thymeleaf lỗi 500 trong jar.
- Đóng gói JSP trong jar, chạy được trong IDE nhưng deploy thì hỏng.
- Nhầm Model của MVC với entity trong database.
::::

PR chỉ thêm một dòng: `@EnableWebMvc` trên `WebConfig`, ghi chú "để cấu hình CORS cho gọn". Test xanh, review qua. Deploy xong, `GET /css/app.css` đang từ 200 thành 404, trang quản trị chỉ còn chữ đen trên nền trắng. Các dòng `spring.mvc.*` trong file cấu hình cũng thôi có tác dụng.

Không test nào gọi thử một file tĩnh nên không ai thấy trước. Để hiểu vì sao một annotation làm được chuyện đó, hãy đi theo một request từ lúc nó vào app.

## Các chặng xử lý request trong Spring MVC và mã lỗi

```mermaid
flowchart LR
  R["Request"] --> F["Filter<br/>401 / 403"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>404 / 405"]
  M --> A["Argument resolver<br/>400"]
  A --> C["Controller"]
  C --> J["JSON hoặc tên view"]
```

Đầu tiên là các filter, trong đó có Spring Security. Chúng chạy trước khi Spring MVC biết tới request. Qua được filter thì request tới `DispatcherServlet`, một servlet duy nhất đứng nhận mọi đường dẫn. Nó tra bảng URL để tìm method nào sẽ xử lý (`HandlerMapping`), dựng tham số cho method đó từ path, query và body, gọi controller, rồi đổi kết quả thành JSON hoặc HTML.

Bảng URL được dựng một lần lúc khởi động. Hai method khai trùng đường dẫn thì app không lên, bạn biết ngay chứ không phải chờ tới lúc có người gọi.

Mỗi chặng hỏng theo một kiểu riêng, nên mã lỗi cho biết phải mở file nào ra xem:

| Mã | Chặng | Thường là |
| --- | --- | --- |
| 401, 403 | filter | chưa đăng nhập, thiếu quyền, thiếu CSRF token |
| 404 | tra bảng URL | không có đường dẫn này |
| 405 | tra bảng URL | có đường dẫn nhưng sai method |
| 400 | dựng tham số | JSON hỏng, sai kiểu, `@Valid` không qua |
| 406, 415 | đọc và ghi body | client đòi hoặc gửi kiểu dữ liệu không hỗ trợ |
| 500 | controller trở vào | exception không ai bắt |

Gặp 403 mà ngồi đặt breakpoint trong controller thì chờ mãi không thấy dừng, vì request chưa bao giờ tới đó.

Thứ tự này cũng cho biết nên đặt việc chung ở đâu. Ghi log và trace id cho mọi request thì viết filter. Đo thời gian theo từng endpoint thì dùng `HandlerInterceptor`, vì lúc nó chạy Spring đã biết method nào được chọn.

## @EnableWebMvc tắt auto-configuration của Spring Boot

Spring Boot tự cấu hình sẵn cả chuỗi trên: phục vụ file trong `static/`, đọc `spring.mvc.*`, đăng ký bộ chuyển JSON. Phần cấu hình sẵn đó có một điều kiện: nếu app đã tự khai cấu hình MVC đầy đủ thì Boot không áp dụng phần của mình nữa. Thêm `@EnableWebMvc` nghĩa là app tự khai đầy đủ. Annotation này dành cho Spring không có Boot.

Cần thêm CORS, interceptor hay một thư mục tĩnh thì cho `WebConfig` `implements WebMvcConfigurer` rồi override đúng method cần dùng. Phần còn lại Boot vẫn lo. Sau khi sửa, thêm vào CI một bước chạy file jar thật và gọi thử `/css/app.css`.

## @RestController trả JSON, @Controller trả HTML

`@RestController` ghi object thành JSON. `@Controller` trả về một chuỗi, và chuỗi đó là tên view: Spring ghép thêm thư mục và đuôi file để tìm template rồi render ra HTML.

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

Method `delete` có hai thói quen nên giữ. Xoá đi bằng POST, vì link GET có thể bị trình duyệt tải trước, và CSRF token chỉ được kiểm trên request có ghi. Xoá xong thì redirect, để người dùng bấm F5 chỉ tải lại danh sách chứ không gửi lại form. Mẫu này tên là Post/Redirect/Get. Form nhập sai thì ngược lại: trả thẳng view kèm dữ liệu đã nhập, đừng redirect.

Có app mobile, có đối tác gọi vào, hoặc giao diện nhiều kéo thả thì làm API JSON. Trang nội bộ vài bảng vài form, đội toàn backend, thì mình chọn Thymeleaf. JSP chỉ chạy khi đóng gói war, và nó render bằng một lần chuyển tiếp nội bộ nên dễ vướng Spring Security như ở bài tập 1. Dự án mới không có lý do gì để chọn nó.

## Bài tập

### Bài 1: Trang login JSP bị redirect liên tục với Spring Security

App JSP dùng Spring Security 6 trở lên, trang đăng nhập bị redirect liên tục. AI sửa thành thế này và ghi "đã permit trang login":

```java
@GetMapping("/login") String login() { return "/auth/login"; }

http.authorizeHttpRequests(a -> a
    .requestMatchers("/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

Trang đăng nhập đã vào được chưa? Tìm những gì còn sai và sửa.

::::deep[Lời giải Bài 1]
Vẫn chưa. JSP render bằng một lần forward nội bộ tới `/WEB-INF/view/...`, và từ Security 6 lần forward đó cũng bị kiểm quyền. Đường dẫn ấy không khớp `/login` nên rơi vào `anyRequest().authenticated()`, thế là lại bị đẩy về trang đăng nhập.

```java
http.authorizeHttpRequests(a -> a
    .dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()
    .requestMatchers("/", "/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

Sửa xong bạn sẽ gặp lỗi thứ hai, mã 400. Tên view `"/auth/login"` ghép với prefix `/WEB-INF/view/` thành đường dẫn có `//`, và `StrictHttpFirewall` từ chối nó. Đổi tên view thành `"auth/login"`.

Test bằng MockMvc: `get("/login")` mong `isOk()` và `forwardedUrl("/WEB-INF/view/auth/login.jsp")`. MockMvc không chạy JSP thật, nên vẫn cần gọi thử một lần trên file war.
::::

### Bài 2: Chọn Thymeleaf hay React cho trang quản trị nội bộ

Cần một trang nội bộ xem danh sách đơn và sửa trạng thái, 5 người dùng. Đội có 2 backend, không có frontend. AI đưa hai phương án: (A) `@Controller` với Thymeleaf trong service đang có, (B) một app React mới gọi REST API. Bạn chọn gì, và điều gì sẽ làm bạn đổi ý?

::::deep[Lời giải Bài 2]
Chọn A. Một codebase, một lần deploy. Đăng nhập bằng session cookie, CSRF token Thymeleaf tự chèn vào form, khỏi phải lo CORS hay chỗ cất token.

Đổi sang B khi có app mobile hoặc đối tác cần đúng những API đó, khi giao diện cần kéo thả hay cập nhật tức thời, hoặc khi đội có người làm frontend. Chuyển đổi cũng không quá khó nếu ngay từ đầu controller chỉ gọi service và không chứa nghiệp vụ.
::::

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
