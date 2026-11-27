---
title: "Spring MVC: đường đi của một request qua DispatcherServlet, và khi nào còn cần view"
description: "Mọi request vào Spring MVC đi qua cùng một điểm: filter, DispatcherServlet, HandlerMapping, HandlerAdapter, argument resolver, rồi HttpMessageConverter ra JSON hoặc ViewResolver ra HTML. Biết lỗi 404, 405, 400, 403 sinh ở bước nào, vì sao @EnableWebMvc tắt auto-config của Boot, khi nào còn render ở server (Thymeleaf, JSP, PRG) và bẫy \"//\" với Spring Security, có thí nghiệm chạy thật."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-mvc, dispatcherservlet, thymeleaf, jsp, server-side-rendering]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: **1. DispatcherServlet và view** · [2. Giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) · [3. Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification)

:::summary
```mermaid
flowchart LR
  R["Request"] --> F["Filter<br/>(Security)"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>404 / 405"]
  M --> A["Argument resolver<br/>400"]
  A --> C["Controller"]
  C --> J["JSON<br/>(@RestController)"]
  C --> V["View HTML<br/>(@Controller)"]
```

- Mọi request vào **DispatcherServlet**: `HandlerMapping` tìm handler, `HandlerAdapter` gọi controller, kết quả thành JSON hoặc HTML.
- Bảng URL → method dựng **một lần lúc khởi động**; trùng mapping thì app không khởi động.
- Biết bước nào sinh lỗi nào: filter 401/403, mapping 404/405, binding 400, converter 406/415.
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

## 1. Vấn đề thật

Một PR thêm `@EnableWebMvc` vào `WebConfig` "để cấu hình CORS cho gọn". Test xanh, review qua. Sau deploy, `GET /css/app.css` từ 200 thành 404, trang quản trị mất style; các property `spring.mvc.*` cũng thôi có tác dụng. Không test nào kiểm file tĩnh.

## 2. Vì sao cần hiểu đường đi

**Ý chính:** web framework nào cũng có một **front controller**: một điểm vào nhận mọi request, tra bảng route, dựng tham số, gọi handler, rồi đổi kết quả thành response. Lỗi phát sinh ở bước nào thì mang mã của bước đó.

```mermaid
flowchart TD
  A["Request vào Tomcat"] --> B["Chuỗi filter: Security, CORS, log"]
  B --> C["DispatcherServlet"]
  C --> D["HandlerMapping: URL + method ra handler"]
  D --> E["Argument resolver: path, query, body"]
  E --> G["Controller"]
  G --> H{"Kiểu trả về"}
  H -->|"object"| I["HttpMessageConverter: JSON"]
  H -->|"tên view"| K["ViewResolver: HTML"]
```

| Bước | Hỏng thì | Mã thường gặp |
| --- | --- | --- |
| Filter (Spring Security) | chưa đăng nhập, thiếu quyền, thiếu CSRF | 401, 403 |
| HandlerMapping | không có route; có route nhưng sai method | 404, 405 |
| Argument resolver | JSON hỏng, sai kiểu tham số, `@Valid` không qua | 400 |
| Message converter | client đòi kiểu không hỗ trợ; gửi kiểu không đọc được | 406, 415 |
| Controller, service | exception chưa bắt | 500 (hoặc mã từ `@ControllerAdvice`) |

Cùng mô hình: Express có middleware rồi router, Go có `http.ServeMux` và middleware bọc handler, ASP.NET Core có routing middleware. Bảng route ở Spring dựng lúc khởi động, nên lỗi trùng mapping hiện ngay, không đợi request.

## 3. Mô hình tư duy

**Ý chính:** đặt mỗi việc ở đúng tầng: việc cho mọi request ở filter, việc cần biết handler ở interceptor, việc đổi exception thành response ở `@ControllerAdvice`.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `@RestController` + SPA hay mobile | có app mobile, UI nhiều tương tác, nhiều client | trang quản trị nội bộ nhỏ, một đội |
| `@Controller` + Thymeleaf | trang quản trị, shop nhỏ, cần SEO mà không có đội frontend | API cho mobile hay đối tác |
| JSP | dự án cũ đóng gói war | dự án mới, đóng gói jar |
| `implements WebMvcConfigurer` | thêm CORS, interceptor, resource handler, formatter | |
| `@EnableWebMvc` | ứng dụng Spring không có Boot, muốn tự cấu hình hết | ứng dụng Spring Boot |
| Filter | log, trace id, xác thực: mọi request, kể cả file tĩnh | cần biết controller nào xử lý |
| `HandlerInterceptor` | cần handler đã chọn (đo thời gian theo endpoint) | thay thế Spring Security |

## 4. Trong Java

**Ý chính:** hai kiểu controller dùng chung DispatcherServlet, chỉ khác bước cuối; cấu hình thêm thì implement `WebMvcConfigurer`, không bật `@EnableWebMvc`.

```java
@RestController                                   // = @Controller + @ResponseBody
@RequestMapping("/api/products")
class ProductApi {
    @GetMapping
    Page<ProductDto> list(Pageable pageable) { return service.search(pageable); }   // object thành JSON
}

@Controller
class ProductPage {
    @GetMapping("/products")
    String list(Pageable pageable, Model model) {
        model.addAttribute("page", service.search(pageable));
        return "products/list";                  // tên view, không có "/" ở đầu
    }
}

@Configuration                                    // KHÔNG có @EnableWebMvc
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**").allowedOrigins("https://app.example.com");
    }
}
```

Thí nghiệm trong bài chạy trên Spring Boot 3.5.9; tài liệu Spring Boot 4 và Spring Security 7 vẫn mô tả đúng các cơ chế này (`@EnableWebMvc` tắt auto-config, Security kiểm mọi dispatcher type). Ngôn ngữ khác: NestJS có controller + interceptor + exception filter; Go thường tự ghép router và middleware; ASP.NET Core MVC có controller, filter và Razor view.

::::deep[MVC trong Spring: ai làm gì]
"Model" của Spring MVC là dữ liệu controller đưa cho view, không phải các bảng trong database.

| Thành phần | Trong dự án lab | Việc |
| --- | --- | --- |
| Controller | `ProductController`, `AdminUserController` | đọc tham số, gọi service, chọn view |
| Model | `Model` (một map tên → giá trị) | dữ liệu cho view: `page`, `form`, `message` |
| View | `templates/products/list.html` | sinh HTML từ model |
| Service, repository | `ProductService`, `ProductRepository` | nghiệp vụ, truy vấn (không thuộc MVC) |

Entity là mô hình **miền** (domain model); Model của MVC là dữ liệu **cho view**. Đưa thẳng entity ra view hay nhận entity từ form là nguồn của lỗi lazy loading và mass assignment.

MVC (Model, View, Controller) tách ba việc để mỗi phần đổi được mà không kéo phần kia. Controller được tạo và tiêm phụ thuộc như mọi bean khác; cơ chế đó ở bài [IoC và DI](/posts/ioc-va-dependency-injection).
::::

::::deep[Đường đi của một request: từng bước và các chiến lược in ra thật]
Filter (có Spring Security) chạy trước; DispatcherServlet không tự xử lý mà điều phối các "chiến lược", mỗi cái là một interface thay được.

```mermaid
flowchart TD
  A[Trình duyệt: GET /products?page=2] --> B[Tomcat: chuỗi filter, có Spring Security]
  B --> C[DispatcherServlet]
  C --> D[HandlerMapping: URL + method HTTP ra handler]
  D --> E[HandlerAdapter: gọi method controller]
  E --> F[Argument resolver: dựng tham số Pageable, Model, @PathVariable]
  F --> G[Controller gọi service, trả về tên view products/list]
  G --> H[Return value handler]
  H -->|@Controller trả String| I[ViewResolver: tên view ra View]
  I --> J[View render HTML vào response]
  H -->|@ResponseBody| K[HttpMessageConverter: object ra JSON]
```

| # | Bước | Việc chính |
| --- | --- | --- |
| 1 | Filter | Spring Security chặn request chưa đăng nhập, thiếu CSRF trước controller |
| 2 | HandlerMapping | Không khớp: 404; khớp URL sai method: 405 |
| 3 | HandlerAdapter | `RequestMappingHandlerAdapter` gọi method có annotation |
| 4 | Argument resolver | Dựng `Pageable`, `@AuthenticationPrincipal`, `Model` |
| 5 | Return value handler | `String` là tên view; `@ResponseBody` qua Jackson thành JSON |
| 6 | ViewResolver, View | `"products/list"` → `classpath:/templates/products/list.html` |

:::til[Mapping được dựng một lần lúc khởi động]{level=mid}
Spring không quét controller ở mỗi request: bảng URL → method dựng một lần, nên hai method trùng URL làm app **không khởi động được** (`Ambiguous mapping`).
:::

- HandlerMapping: `RequestMappingHandlerMapping` giữ bảng `@GetMapping`/`@PostMapping`; ví dụ GET vào `@PostMapping` là 405. In bảng của lab: 18 handler method.
- `@PageableDefault Pageable` đọc `page`, `size`, `sort`; `@AuthenticationPrincipal` lấy user đang đăng nhập; `Model` là map rỗng để controller điền. Object có `@ResponseBody` đi qua `HttpMessageConverter`.
- Lỗi ném ra ở bước 3–5 đi qua `HandlerExceptionResolver`, nơi `@ControllerAdvice` bắt chúng; xem bài [xử lý lỗi Spring Boot](/posts/xu-ly-loi-spring-boot). Lab dùng `GlobalErrors` trả trang `error/page` với status 404, 400, 409.

**Các chiến lược của DispatcherServlet trong lab, in ra thật.** Một test nhỏ in các bean `HandlerMapping` và `ViewResolver` trong context của lab (Spring Boot 3.5.9, có Thymeleaf):

```text
HandlerMapping:
  requestMappingHandlerMapping        RequestMappingHandlerMapping   # @GetMapping, @PostMapping...
  welcomePageHandlerMapping           WelcomePageHandlerMapping      # index.html cho "/"
  beanNameHandlerMapping              BeanNameUrlHandlerMapping
  routerFunctionMapping               RouterFunctionMapping          # kiểu functional
  resourceHandlerMapping              SimpleUrlHandlerMapping        # /css/**, /files/**
ViewResolver:
  viewResolver                        ContentNegotiatingViewResolver # chọn trong các resolver dưới
  thymeleafViewResolver               ThymeleafViewResolver
  beanNameViewResolver                BeanNameViewResolver
  defaultViewResolver                 InternalResourceViewResolver   # JSP, prefix/suffix spring.mvc.view.*
```

DispatcherServlet thử từng HandlerMapping theo thứ tự, cái đầu tiên trả về handler thắng. Vì thế `@GetMapping("/css/app.css")` trong controller sẽ che file tĩnh cùng đường dẫn.

`ContentNegotiatingViewResolver` hỏi các resolver khác rồi chọn view hợp với header `Accept`. Thymeleaf đứng trước `InternalResourceViewResolver`, nên trộn Thymeleaf và JSP trong một ứng dụng sẽ khó đoán view nào được chọn: chọn một.
::::

::::deep[@Controller hay @RestController, SSR hay SPA]
Cùng DispatcherServlet, khác bước cuối: `@Controller` trả tên view (server-side rendering, SSR); `@RestController` = `@Controller` + `@ResponseBody`, ghi dữ liệu (thường JSON).

```java
@Controller
class ProductController {
    @GetMapping({"/", "/products"})
    String list(@ModelAttribute("filter") ProductFilter filter,
                @PageableDefault(size = 12, sort = "id") Pageable pageable, Model model) {
        model.addAttribute("page", service.search(filter, safeSort(pageable)));
        return "products/list";                   // tên view, không phải nội dung
    }
}

@RestController
@RequestMapping("/api/products")
class ProductApi {
    @GetMapping
    Page<ProductDto> list(Pageable pageable) { ... }   // object thành JSON
}
```

Hai kiểu sống chung được, thường tách bằng tiền tố `/api/**` và hai `SecurityFilterChain` (form login cho trang, token cho API).

:::tradeoff[Render ở server hay SPA gọi REST API]{level=mid}
| | SSR (MVC + Thymeleaf) | SPA + REST |
| --- | --- | --- |
| Hợp với | Trang quản trị nội bộ, shop nhỏ, đội ít người | Có app mobile, UI rất tương tác |
| Được | Một codebase, SEO sẵn, bảo mật đơn giản | UI mượt, tách đội, API dùng lại |
| Mất | Tương tác phức tạp cần thêm JS | Hai codebase, CORS, lưu token |
:::

- SSR: một lần deploy, trang đầu hiện nhanh, bảo mật bằng session cookie + CSRF token trong form. Đổi lại mỗi thao tác tải lại trang, khó dùng chung backend cho mobile.
- SPA: frontend và backend tách đội; SEO cần SSR phía frontend.
- Có thể lai: SSR cho trang, vài endpoint JSON cho AJAX (như nút "thêm vào giỏ").
- Mô hình web truyền thống so với Web API ở bài [web và REST API](/posts/web-va-rest-api); thiết kế REST ở [thiết kế REST API với Spring Boot](/posts/thiet-ke-rest-api-spring-boot).
::::

::::deep[Model, tên view và ViewResolver]
Controller trả tên logic như `"admin/users/list"`; ViewResolver ghép prefix và suffix để tìm file, nên controller không biết view là Thymeleaf hay JSP.

| Kiểu trả về | Ý nghĩa |
| --- | --- |
| `String` | tên view (hoặc `redirect:`, `forward:`) |
| `ModelAndView` | tên view và model gói trong một object (kiểu cũ, vẫn dùng được) |
| `void` | tên view suy ra từ URL; khó đọc, tránh |
| object + `@ResponseBody` | ghi thẳng vào body, không có view |

Thymeleaf: Boot đặt sẵn prefix `classpath:/templates/` và suffix `.html`. JSP: chỉ cần hai dòng, Boot tự tạo `InternalResourceViewResolver`:

```properties
spring.mvc.view.prefix=/WEB-INF/view/
spring.mvc.view.suffix=.jsp
```

Tên view **không có `/` ở đầu** và trùng cây thư mục (`admin/users/edit` → `templates/admin/users/edit.html`); lý do ở phần "Bẫy //" bên dưới.

`Model`, `ModelMap` và `ModelAndView` khác nhau ở cách viết, cùng đổ về một map; dùng `Model` làm tham số là gọn nhất. Không cần tự viết bean `ViewResolver` cho JSP.
::::

::::deep[redirect:, forward: và PRG]
`forward:` chuyển **trong server**, trình duyệt không biết; `redirect:` trả 302 để **trình duyệt** GET mới. Sau POST thay đổi dữ liệu, luôn redirect: Post/Redirect/Get (PRG).

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant S as Server
    B->>S: POST /admin/users/7 (form sửa user)
    S->>S: lưu, thêm flash "Đã lưu"
    S-->>B: 302 Location /admin/users
    B->>S: GET /admin/users
    S-->>B: 200 trang danh sách + "Đã lưu"
    Note over B: F5 chỉ gửi lại GET, không gửi lại form
```

Form có lỗi thì **không** redirect, trả lại view để giữ dữ liệu và lỗi:

```java
@PostMapping("/{id}")
String update(@PathVariable Long id, @Valid @ModelAttribute("form") UserForm form, BindingResult result,
              Model model, RedirectAttributes ra) {
    if (result.hasErrors()) { model.addAttribute("user", find(id)); return "admin/users/edit"; }
    // ... lưu
    ra.addFlashAttribute("message", "Đã lưu");
    return "redirect:/admin/users";
}
```

:::til[Flash attribute sống qua đúng một redirect]{level=mid}
`addFlashAttribute` cất giá trị vào session cho đúng request GET kế tiếp; `addAttribute` gắn vào **URL**, lộ và bị log.
:::

:::pitfall[Xoá hay sửa dữ liệu bằng link GET]{level=mid}
CSRF token không kiểm GET, nên một `<img src="/admin/users/7/delete">` ở trang khác đủ xoá dữ liệu. Dùng `@PostMapping("/{id}/delete")` trong `<form method="post">`.
:::

- Không có PRG, F5 sau khi đặt hàng gửi lại form và có thể tạo đơn thứ hai. Server vẫn phải chống trùng ([phần 2](/posts/gio-hang-va-dat-hang-spring)); PRG chỉ bớt tai nạn phía trình duyệt.
- Model chỉ sống trong một request nên mất khi redirect. Flash (`RedirectAttributes.addFlashAttribute`): request GET kế tiếp lấy ra đưa vào model rồi xoá. `addAttribute` cho `?message=...` trên thanh địa chỉ. Flash cần session, nên không dùng được cho API stateless.
- GET phải an toàn: trình duyệt prefetch link, crawler đi theo link. Thymeleaf tự chèn CSRF token vào form. Test của lab xác nhận: GET trả 405, POST thiếu token trả 403, POST đủ token mới xoá.
::::

::::deep[Thymeleaf hay JSP, và @EnableWebMvc]
Với Spring Boot chọn Thymeleaf: chạy trong jar, cấu hình sẵn; JSP chỉ chạy khi đóng gói war.

| | Thymeleaf | JSP + JSTL |
| --- | --- | --- |
| Vị trí | `src/main/resources/templates/` | `src/main/webapp/WEB-INF/view/` |
| Đóng gói | jar hay war | **chỉ war** (hoặc chạy từ IDE) |
| Thư viện | `spring-boot-starter-thymeleaf` | `tomcat-embed-jasper`, JSTL API + bản cài đặt |
| Mở file bằng trình duyệt | ra HTML hợp lệ (natural template) | không, toàn tag `<c:...>` |
| Render | trực tiếp vào response | **forward** tới servlet JSP |

Dòng cuối là gốc của bẫy "//": JSP render bằng một lần forward nội bộ, đi qua chuỗi filter lần nữa.

:::pitfall[JSP trong jar chạy độc lập]{level=mid}
IDE đọc thẳng `src/main/webapp` nên chạy được; jar thì JSP không hoạt động, lỗi chỉ lộ khi deploy. Dùng `<packaging>war</packaging>` hoặc Thymeleaf.
:::

:::pitfall[Thêm @EnableWebMvc vào ứng dụng Spring Boot]{level=mid}
`@EnableWebMvc` làm `WebMvcAutoConfiguration` lùi lại; trên lab `GET /css/app.css` từ **200 thành 404**. Chỉ cần implement `WebMvcConfigurer`.
:::

- Tài liệu Boot liệt kê JSP là một giới hạn: với packaging jar, container nhúng không tìm thấy thư mục `webapp` trong jar. War vẫn chạy được bằng `java -jar`, như thí nghiệm ở phần "Bẫy //". Dự án mới: dùng Thymeleaf.
- View engine là công cụ sinh HTML từ template và dữ liệu.
- Nhiều hướng dẫn tạo class cấu hình có `@EnableWebMvc` cộng một bean `InternalResourceViewResolver`. Trong Boot, `@EnableWebMvc` nghĩa là "tôi tự cấu hình MVC từ đầu". Mất theo: phục vụ file từ `classpath:/static`, các property `spring.mvc.*`, converter và formatter mặc định của Boot.
- Thí nghiệm thêm `@EnableWebMvc` vào `WebConfig`: trang Thymeleaf và `Pageable` vẫn chạy (chúng có auto-config riêng), nên lỗi rất dễ bị bỏ sót. Thêm cấu hình bằng `implements WebMvcConfigurer` trong một `@Configuration`.

**Cài JSP đúng cách trên Spring Boot 3, và JSTL theo namespace Jakarta.** Dependency (không ghi version, Boot quản lý cả ba):

```xml
<packaging>war</packaging>
...
<dependency>
  <groupId>org.apache.tomcat.embed</groupId>
  <artifactId>tomcat-embed-jasper</artifactId>
</dependency>
<dependency>
  <groupId>jakarta.servlet.jsp.jstl</groupId>
  <artifactId>jakarta.servlet.jsp.jstl-api</artifactId>
</dependency>
<dependency>
  <groupId>org.glassfish.web</groupId>
  <artifactId>jakarta.servlet.jsp.jstl</artifactId>
</dependency>
```

Đầu file JSP, dùng URI mới của JSTL 3 (namespace `jakarta.tags.*`). URI cũ `http://java.sun.com/jsp/jstl/core` vẫn được chấp nhận để tương thích, nhưng code mới nên dùng tên mới:

```jsp
<%@ page contentType="text/html" pageEncoding="UTF-8" %>
<%@ taglib prefix="c"    uri="jakarta.tags.core" %>
<%@ taglib prefix="fmt"  uri="jakarta.tags.fmt" %>
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>

<c:forEach var="p" items="${page.content}">
  <p>${p.name}: <fmt:formatNumber value="${p.price}" type="number" maxFractionDigits="0"/> đ</p>
</c:forEach>
```

`${p.name}` trong JSP **không tự escape HTML**: tên sản phẩm chứa `<script>` sẽ chạy (XSS). Dùng `<c:out value="${p.name}"/>`. Thymeleaf `th:text` escape sẵn. XSS ở bài [tấn công web](/posts/tan-cong-web-va-owasp-top-10).

Định dạng tiền: `type="currency"` phụ thuộc locale và bản JDK. Trong thí nghiệm với `<fmt:setLocale value="vi_VN"/>`, kết quả là `₫25,000,000`, không phải `25.000.000 ₫` như mong đợi. Định dạng số rõ ràng như trên rồi tự thêm "đ" thì kết quả ổn định hơn; Thymeleaf có `#numbers.formatDecimal(p.price, 0, 'POINT', 0, 'COMMA')`.
::::

::::deep[File tĩnh và WebMvcConfigurer]
Boot phục vụ sẵn mọi file trong `classpath:/static/` tại gốc URL; đường dẫn khác (như ảnh upload ngoài jar) thì thêm resource handler.

`src/main/resources/static/css/app.css` → `GET /css/app.css`, không cần controller. Lab thêm đúng một handler cho file upload, giữ nguyên auto-config:

```java
@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class WebConfig implements WebMvcConfigurer {       // không có @EnableWebMvc
    private final StorageProperties props;
    public WebConfig(StorageProperties props) { this.props = props; }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/files/**")
                .addResourceLocations(props.dir().toAbsolutePath().toUri().toString());
    }
}
```

- Boot cũng phục vụ `public/`, `resources/`, `META-INF/resources/`.
- Nhiều hướng dẫn để CSS trong `src/main/webapp/resources/` nên phải tự khai báo handler `/css/**`; để trong `static/` thì khỏi.
- Bootstrap, jQuery: CDN có `integrity`, hoặc WebJars để Maven quản lý version.
- Cache dài: `spring.web.resources.cache.cachecontrol.max-age=365d` cùng `spring.web.resources.chain.strategy.content.enabled=true` (URL kèm hash nội dung).
::::

::::deep[Bẫy "//" khi dùng Spring Security 6 (và 7)]
Tên view `"/auth/login"` + prefix `/WEB-INF/view/` thành `/WEB-INF/view//auth/login.jsp`; lần forward đi qua Security, `StrictHttpFirewall` thấy `//` và từ chối.

| Nửa cơ chế | Vì sao |
| --- | --- |
| Firewall | `StrictHttpFirewall` chặn `//`, `..`, `;` vì hay dùng để lách luật phân quyền |
| Security 6 kiểm forward | `authorizeHttpRequests` áp cho **mọi dispatcher type**, gồm FORWARD, ERROR; bản 5 chỉ kiểm request gốc |

Thí nghiệm (Spring Boot 3.5.9, Security 6.5.7, war chạy bằng `java -jar`): `/a` trả `"/auth/login"`, `/b` trả `"auth/login"`, cả hai `permitAll()`.

| Cấu hình | `/a` (có `/` đầu) | `/b` (không `/` đầu) |
| --- | --- | --- |
| Không cho phép FORWARD | 302 về `/login` | **302 về `/login`** |
| `dispatcherTypeMatchers(FORWARD, ERROR).permitAll()` | **400**, log: `RequestRejectedException: ... potentially malicious String "//"` | **200**, trang hiện đúng |

Bỏ `/` thôi **chưa đủ**: forward tới `/WEB-INF/view/auth/login.jsp` rơi vào `anyRequest().authenticated()`. Cần cả hai:

```java
http.authorizeHttpRequests(a -> a
    .dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()
    .requestMatchers("/", "/login", "/register", "/css/**").permitAll()
    .anyRequest().authenticated());
```

:::pitfall[Tên view bắt đầu bằng dấu "/" khi có Spring Security 6]{level=mid}
Thymeleaf không forward nhưng có bẫy riêng: `"/auth/login"` chạy từ IDE được, `java -jar` fat jar trả **500**. Tên view luôn tương đối với prefix.
:::

Cho phép FORWARD an toàn vì chỉ code server mới tạo forward; request gốc đã qua kiểm tra ở lượt đầu. Lời giải thích hay gặp "do thừa dấu /, trước khi có Security thì không lỗi" đúng triệu chứng nhưng thiếu hai nửa cơ chế trên.

Thí nghiệm trên lab với `return "/auth/login"`:

| Cách chạy | `"/auth/login"` | `"auth/login"` |
| --- | --- | --- |
| Từ IDE (classpath là thư mục `target/classes`) | 200 | 200 |
| `java -jar` fat jar | **500** `TemplateInputException: Error resolving template [/auth/login]` | 200 |

Đường dẫn `templates//auth/login.html` tìm được trong thư mục nhưng không tìm được trong jar. Cả hai biến thể đều chỉ lộ ra **sau khi deploy**. Viết test kiểm `view().name(...)` và thêm một bước smoke test chạy đúng file jar trong CI.
::::

::::deep[Trang quản lý user theo đúng đường đi của MVC (bài thực hành)]
Đề: làm khu `/admin/users` gồm danh sách có phân trang, trang sửa (họ tên, số điện thoại, vai trò, ảnh đại diện) và nút xoá. Yêu cầu: URL theo tài nguyên, sau POST thành công thì redirect với thông báo, form lỗi thì hiện lại form, xoá không được bằng GET, user thường vào thì bị chặn. Viết test chứng minh.

Controller (lab, rút gọn):

```java
@Controller
@RequestMapping("/admin/users")
public class AdminUserController {
    private final UserRepository users; private final FileStorageService storage;
    public AdminUserController(UserRepository users, FileStorageService storage) { this.users = users; this.storage = storage; }

    @GetMapping
    String list(@PageableDefault(size = 10, sort = "id") Pageable pageable, Model model) {
        model.addAttribute("page", users.findAll(pageable));
        return "admin/users/list";
    }

    @GetMapping("/{id}/edit")
    String edit(@PathVariable Long id, Model model) {
        AppUser u = find(id);
        UserForm f = new UserForm();
        f.setFullName(u.getFullName()); f.setPhone(u.getPhone()); f.setRole(u.getRole());
        model.addAttribute("form", f); model.addAttribute("user", u);
        return "admin/users/edit";
    }

    @PostMapping("/{id}")
    String update(@PathVariable Long id, @Valid @ModelAttribute("form") UserForm form, BindingResult result,
                  @RequestParam(name = "avatar", required = false) MultipartFile avatar,
                  Model model, RedirectAttributes ra) {
        AppUser u = find(id);
        if (result.hasErrors()) { model.addAttribute("user", u); return "admin/users/edit"; }
        u.setFullName(form.getFullName()); u.setPhone(form.getPhone()); u.setRole(form.getRole());
        if (avatar != null && !avatar.isEmpty()) u.setAvatar(storage.store(avatar, "avatar"));
        users.save(u);
        ra.addFlashAttribute("message", "Đã lưu");
        return "redirect:/admin/users";
    }

    @PostMapping("/{id}/delete")
    String delete(@PathVariable Long id, RedirectAttributes ra) {
        users.deleteById(id);
        ra.addFlashAttribute("message", "Đã xoá");
        return "redirect:/admin/users";
    }

    private AppUser find(Long id) { return users.findById(id).orElseThrow(() -> new NotFoundException("user " + id)); }
}
```

View danh sách: nút xoá là một form POST, Thymeleaf tự thêm input `_csrf`:

```html
<p th:text="${message}"></p>
<tr th:each="u : ${page.content}">
  <td th:text="${u.email}"></td>
  <td><form th:action="@{/admin/users/{id}/delete(id=${u.id})}" method="post"><button>Xoá</button></form></td>
</tr>
```

Phân quyền `/admin/**` nằm ở `SecurityFilterChain`. `NotFoundException` được `@ControllerAdvice` đổi thành trang 404.

Test MockMvc (đã chạy, nằm trong 23 test của lab, tất cả pass):

```java
@Test void deleteUserNeedsPostAndAdmin() throws Exception {
    mvc.perform(get("/admin/users/" + alice.getId() + "/delete").with(user(me(admin))))
       .andExpect(status().isMethodNotAllowed());                         // 405
    mvc.perform(post("/admin/users/" + alice.getId() + "/delete").with(user(me(admin))))
       .andExpect(status().isForbidden());                                // thiếu CSRF
    mvc.perform(post("/admin/users/" + alice.getId() + "/delete").with(user(me(admin))).with(csrf()))
       .andExpect(redirectedUrl("/admin/users"));
}

@Test void userCannotOpenAdmin() throws Exception {
    mvc.perform(get("/admin").with(user(me(alice)))).andExpect(status().isForbidden())
       .andExpect(forwardedUrl("/access-denied"));
}
```

Senior sẽ cải thiện thêm:

- Xoá mềm (cột `deleted_at`) hoặc chặn xoá user đã có đơn hàng, thay vì `deleteById` gây lỗi khoá ngoại.
- Admin không được tự hạ quyền hay xoá chính mình; ghi audit log ai sửa vai trò của ai.
- Controller gọi một `UserAdminService` có `@Transactional`, thay vì gọi thẳng repository, khi logic lớn dần.
- Kiểm `view().name(...)` cho mọi GET để bắt sớm tên view sai.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [Spring Boot: Spring MVC auto-configuration](https://docs.spring.io/spring-boot/reference/web/servlet.html): muốn giữ cấu hình của Boot thì thêm `WebMvcConfigurer` *không* kèm `@EnableWebMvc`; `@EnableWebMvc` là tự kiểm soát toàn bộ MVC. Cùng trang: mục "JSP Limitations", JSP chạy với war trên Tomcat và Jetty.
- [Spring Security: Authorize HttpServletRequests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html): `AuthorizationFilter` chạy ở mọi dispatch (REQUEST, FORWARD, ERROR, INCLUDE); ví dụ `dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()`.
- [`StrictHttpFirewall`](https://docs.spring.io/spring-security/reference/api/java/org/springframework/security/web/firewall/StrictHttpFirewall.html): mặc định từ chối `//` (cả dạng mã hoá `%2F%2F`).
::::

## 5. Làm việc với AI

**Ý chính:** AI hay chép cấu hình từ hướng dẫn cũ (Spring không có Boot): thêm `@EnableWebMvc`, tự khai báo `InternalResourceViewResolver`, viết tên view bắt đầu bằng `/`.

**Giao cho AI:** viết controller và DTO theo quy ước repo, viết test MockMvc cho từng mã 400/404/405, dịch template JSP sang Thymeleaf, liệt kê mapping bằng Actuator `/actuator/mappings`.

**Tự kiểm trong code AI viết:**

- [ ] Không có `@EnableWebMvc` trong ứng dụng Boot: `grep -r EnableWebMvc src/`.
- [ ] Không tự khai báo bean `ViewResolver` khi Boot đã có; JSP chỉ cần `spring.mvc.view.prefix` và `suffix`.
- [ ] Tên view không bắt đầu bằng `/`; có test `view().name(...)`.
- [ ] Sau POST thay đổi dữ liệu là `redirect:`; xoá, sửa không đi qua GET.
- [ ] Logic xác thực ở Spring Security, không ở `HandlerInterceptor` tự viết.
- [ ] CI có smoke test chạy đúng file jar (`java -jar`) và gọi một file tĩnh.

**Prompt mẫu:**

```text
Thêm interceptor đo thời gian xử lý theo endpoint cho Spring Boot 4 (Java 21).
Dùng WebMvcConfigurer.addInterceptors, KHÔNG thêm @EnableWebMvc, KHÔNG khai báo lại ViewResolver.
Tag metric theo pattern của handler (ví dụ /api/orders/{id}), không theo URL thô.
Viết test MockMvc: GET /api/orders/7 ghi metric với tag /api/orders/{id}; GET /css/app.css vẫn trả 200.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán theo đường đi của request: duyệt cấu hình, chọn kiểu render, chẩn đoán lỗi sau deploy.

### Bài 1: Duyệt "sửa lỗi trang đăng nhập"

App JSP + Spring Security 6. Trang đăng nhập bị redirect vòng vòng; AI sửa như dưới và ghi: "đã permit trang login". Lỗi còn không, vì sao, sửa thế nào?

```java
@GetMapping("/login") String login() { return "/auth/login"; }

http.authorizeHttpRequests(a -> a
    .requestMatchers("/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

::::deep[Lời giải Bài 1]
Còn lỗi. Security 6 kiểm cả lần **forward** tới `/WEB-INF/view/...auth/login.jsp`; forward đó không khớp `/login` nên rơi vào `anyRequest().authenticated()` và lại bị đòi đăng nhập: vòng lặp. Thêm `dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()`.

Chưa đủ: tên view `"/auth/login"` ghép prefix thành `/WEB-INF/view//auth/login.jsp`, `StrictHttpFirewall` từ chối `//` và trả 400 (thí nghiệm ở mục "Bẫy //"). Đổi thành `"auth/login"`. Test: MockMvc `get("/login")` mong `status().isOk()` và `forwardedUrl("/WEB-INF/view/auth/login.jsp")`, cộng một smoke test trên war thật.
::::

### Bài 2: Chọn giữa hai cách làm trang quản trị

Cần trang quản trị nội bộ cho 5 nhân viên vận hành: danh sách đơn, sửa trạng thái. Đội có 2 backend, không có frontend. AI đưa hai phương án: (A) `@Controller` + Thymeleaf trong service hiện có; (B) SPA React mới gọi REST API. Chọn, nêu lý do, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **A**: một codebase, một lần deploy, bảo mật bằng session cookie + CSRF token Thymeleaf tự chèn, không cần CORS hay lưu token. Nhớ PRG sau POST và xoá bằng POST.

Đổi sang **B** khi: có app mobile hoặc đối tác cần cùng API, UI nhiều tương tác (kéo thả, cập nhật realtime), hoặc có đội frontend riêng. Lai được: Thymeleaf cho trang, vài endpoint JSON cho nút AJAX.
::::

### Bài 3: Đọc sự cố

Một ứng dụng Boot + JSP chạy tốt trong IDE. Sau khi (a) thêm `@EnableWebMvc` thì CSS mất; (b) đóng gói jar và deploy thì mọi trang báo 404; (c) bật Spring Security thì trang đăng nhập bị redirect vòng vòng. Giải thích từng lỗi và cách sửa.

::::deep[Lời giải Bài 3]
(a) `@EnableWebMvc` tắt `WebMvcAutoConfiguration`, mất resource handler mặc định cho `static/`. Bỏ annotation, giữ `implements WebMvcConfigurer`.

(b) JSP không chạy trong executable jar: đổi `<packaging>war</packaging>`, hoặc chuyển sang Thymeleaf.

(c) Security 6 kiểm cả lần forward tới JSP. Forward tới `/WEB-INF/view/...` không được `permitAll` nên bị đòi đăng nhập, và trang đăng nhập lại cần forward: vòng lặp redirect. Thêm `dispatcherTypeMatchers(FORWARD, ERROR).permitAll()`, và bỏ `/` đầu tên view để tránh `//` bị firewall chặn.
::::

## Ghi nhớ

- [ ] Vẽ lại được filter → DispatcherServlet → HandlerMapping → HandlerAdapter → controller → ViewResolver → View.
- [ ] Nói được lỗi 401/403, 404/405, 400, 406/415 sinh ở bước nào.
- [ ] Biết khi nào trả tên view, khi nào trả JSON; `redirect:` khác `forward:` thế nào.
- [ ] Sau POST thì redirect; flash attribute sống qua đúng một redirect.
- [ ] Không đặt `@EnableWebMvc` trong ứng dụng Boot; JSP cần war, dự án mới dùng Thymeleaf.
- [ ] Giải thích được lỗi `//` với Spring Security bằng firewall và việc kiểm FORWARD.
- [ ] Duyệt cấu hình MVC do AI viết: tìm `@EnableWebMvc`, `ViewResolver` tự khai báo, tên view có `/` đầu.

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
