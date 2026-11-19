---
title: "Form binding và validation trong Spring MVC"
description: "Dữ liệu form đi vào object thế nào, vì sao không bind thẳng entity, Bean Validation với BindingResult, hiện lỗi trên Thymeleaf, custom validator mức field và mức class, và lab CRUD user có PRG, flash attribute, xoá bằng POST."
date: 2026-11-18
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-mvc, form-binding, bean-validation, bindingresult, mass-assignment, thymeleaf]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: [1. Maven và cấu trúc dự án](/posts/maven-va-cau-truc-du-an-spring-boot) · [2. DispatcherServlet và view](/posts/spring-mvc-dispatcherservlet-va-view) · **3. Form và validation** · [4. Form login với Spring Security](/posts/spring-security-form-login) · [5. Session và remember-me](/posts/spring-session-va-remember-me) · [6. Upload file](/posts/upload-file-spring-mvc) · [7. Giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) · [8. Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification)

Một trang web render ở server sống nhờ form: tạo user, sửa sản phẩm, đăng ký, đặt hàng. Bài này đi từ lúc trình duyệt gửi chuỗi `name=value` tới lúc controller nhận một object đã kiểm tra, và trang hiện lỗi đúng dưới ô nhập. Phía REST (lỗi trả về dạng JSON) đã có ở bài [xử lý lỗi và validate DTO](/posts/xu-ly-loi-spring-boot); ở đây là phía form HTML.

:::summary
- `@ModelAttribute` tạo object, chép từng tham số request vào field qua `WebDataBinder`, đổi kiểu (String → enum, số, ngày). Lỗi đổi kiểu là **binding error** (`typeMismatch`), khác lỗi validation.
- Đừng bind thẳng entity: client gửi thêm `role=ADMIN` là được ghi. Dùng **form DTO** chỉ có field được phép sửa.
- Bean Validation là **spec**, Hibernate Validator là **implementation**. `spring-boot-starter-validation` mang cả hai, không cần tự khai báo version.
- `BindingResult` phải đứng **ngay sau** tham số `@Valid`. Đặt sai chỗ thì handler không chạy, người dùng nhận 400 thay vì form có lỗi.
- Validator mức class (so hai field) và validator inject repository (email trùng) đều làm được, nhưng email trùng vẫn cần **unique constraint** trong DB.
- Sau POST thành công: **redirect** (PRG), thông báo bằng flash attribute. Xoá bằng POST + CSRF, không bằng link GET.

**Hình dung:** binder là nhân viên nhập liệu chép từ tờ đơn giấy sang hồ sơ; validator là người duyệt hồ sơ. Nhân viên chép sai kiểu (ghi chữ vào ô số) là lỗi binding; hồ sơ chép đúng nhưng thiếu chữ ký là lỗi validation.
:::

::::sheet
### Form đi vào object thế nào
Trình duyệt chỉ gửi **chuỗi**. Spring tạo object form, **`WebDataBinder`** chép và đổi kiểu từng tham số, ghi lỗi vào **`BindingResult`**, rồi mới validate.

```mermaid
flowchart TD
  A["Request: toàn chuỗi"] --> B["Tạo object form"]
  B --> C["WebDataBinder chép + đổi kiểu"]
  C -->|đổi kiểu hỏng| E["Lỗi binding: typeMismatch"]
  C --> D["Bean Validation: @Valid"]
  D --> R["BindingResult gom mọi lỗi"]
  E --> R
```

### Form DTO, không bind entity
Binder chép **mọi** tham số khớp tên field. Bind thẳng entity thì client gửi thêm `role=ADMIN` là được ghi (**mass assignment**). Form DTO chỉ chứa field được phép sửa.

- Entity `User` có `role`, `passwordHash`: nguy hiểm
- `UserForm` chỉ có field trên form: an toàn
- `save()` với id từ form ghi đè cột vắng mặt

### Bean Validation
**Bean Validation** là spec (annotation, API), **Hibernate Validator** là implementation. `spring-boot-starter-validation` mang cả hai.

| Annotation | Cấm | Vẫn qua |
| --- | --- | --- |
| `@NotNull` | `null` | `""` |
| `@NotEmpty` | `null`, rỗng | `"   "` |
| `@NotBlank` | `null`, rỗng, toàn khoảng trắng | |

### BindingResult ngay sau @Valid
`BindingResult` gắn với tham số **đứng ngay trước nó**. Thiếu hoặc sai chỗ thì handler không chạy, người dùng nhận 400.

```java
@PostMapping("/register")
String register(@Valid @ModelAttribute("form")
        RegisterForm form, BindingResult result,
        RedirectAttributes ra) {
    if (result.hasErrors()) return "auth/register";
    users.save(toUser(form));
    ra.addFlashAttribute("message", "Đăng ký xong");
    return "redirect:/login"; // PRG
}
```

### Validator tự viết và DB
Annotation có `@Constraint` cộng class `ConstraintValidator`: đặt trên field để kiểm một giá trị, trên class để so hai field (mật khẩu nhập lại).

- Email trùng vẫn cần **unique constraint** trong DB
- `@Size` phải khớp độ dài cột, mặc định `varchar(255)`
- Validate ở trình duyệt chỉ để tiện, server mới tin được

### Ghi nhớ
- Lỗi đổi kiểu là binding error, khác validation error.
- Nhận form bằng DTO, không bằng entity.
- `BindingResult` đứng ngay sau tham số `@Valid`.
- POST xong thì redirect, báo bằng flash attribute.
### Điểm phỏng vấn
- Bean Validation vs Hibernate Validator? → Spec và implementation tham chiếu của nó.
- Mass assignment phòng thế nào? → Form DTO chỉ chứa field được phép.
- Có validator email trùng, cần unique? → Có; hai request đồng thời vẫn cùng insert.
### Lỗi thường gặp
- Đặt `BindingResult` sai chỗ, người dùng thấy trang 400 thay vì form lỗi.
- Xoá bằng link GET thay vì POST có CSRF.
- `@Size` lớn hơn cột DB: chuỗi dài lọt validation, vỡ thành 500.
::::


## 1. Dữ liệu form đi vào object thế nào

**Ý chính:** trình duyệt chỉ gửi chuỗi. Spring tạo object form, dùng `WebDataBinder` chép và đổi kiểu từng tham số, ghi lỗi vào `BindingResult`, rồi mới chạy validation.

Một form có hai request. `GET` mở form: controller đặt một object rỗng (hoặc dữ liệu cũ) vào `Model`, view dùng nó để điền các ô. `POST` gửi form: body là `application/x-www-form-urlencoded`, ví dụ `fullName=Alice&role=USER`.

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant D as DispatcherServlet
    participant W as WebDataBinder
    participant V as Validator
    participant C as Controller
    B->>D: POST /register (fullName=Al, role=BOSS)
    D->>W: Tạo RegisterForm, chép và đổi kiểu từng tham số
    W-->>D: Lỗi đổi kiểu ghi vào BindingResult
    D->>V: @Valid thì chạy Bean Validation
    V-->>D: Lỗi ràng buộc ghi vào cùng BindingResult
    D->>C: register(form, bindingResult)
    C-->>B: Có lỗi thì render lại form, không thì redirect
```

- **Tạo object**: class có constructor không tham số thì dùng nó rồi gọi setter. Record, hay class chỉ có **một** constructor public có tham số, thì Spring 6.1+ truyền tham số request thẳng vào constructor (constructor binding).
- **Đổi kiểu**: `ConversionService` đổi `"USER"` thành `Role.USER`, `"2026-11-18"` thành `LocalDate` (cần `@DateTimeFormat`), `"APPLE,DELL"` thành `List<String>`.
- **Lỗi đổi kiểu**: `role=BOSS` không phải enum hợp lệ, binder ghi lỗi mã `typeMismatch` cho field `role` và để field rỗng. Chạy thử: `errors=2 [role:typeMismatch, fullName:NotBlank]`, hai loại lỗi nằm chung một `BindingResult`.

:::til[Lỗi typeMismatch là lỗi binding, không phải lỗi validation]{level=mid}
`@NotNull` trên field `role` không bao giờ thấy chữ `BOSS`; nó chỉ thấy field rỗng vì binder đã từ chối. Thông báo mặc định của `typeMismatch` là một câu exception dài, không nên cho người dùng xem. Đặt thông báo riêng trong `messages.properties` theo mã lỗi, ví dụ `typeMismatch.form.role=Vai trò không hợp lệ`.
:::

::::deep[Mã lỗi, messages.properties và @InitBinder]
Mỗi lỗi có một danh sách mã, từ cụ thể tới chung. Lỗi `@NotBlank` trên `form.fullName` cho ra:

```text
NotBlank.form.fullName, NotBlank.fullName, NotBlank.java.lang.String, NotBlank
```

Spring tra `messages.properties` theo đúng thứ tự đó, mã nào có trước thì dùng. Nhờ vậy có thể viết một thông báo chung `NotBlank=Không được để trống` và vài thông báo riêng cho field đặc biệt. Trong annotation, `message = "{user.phone.invalid}"` cũng tra theo khoá.

`@InitBinder` chỉnh binder cho một controller (hoặc mọi controller nếu đặt trong `@ControllerAdvice`):

```java
@InitBinder("form")                       // chỉ áp cho model attribute tên "form"
void init(WebDataBinder b) {
    b.registerCustomEditor(String.class, new StringTrimmerEditor(true)); // "  " -> null
}
```

`StringTrimmerEditor(true)` cắt khoảng trắng và đổi chuỗi rỗng thành `null`, để `@NotNull` và `@NotBlank` cùng chặn ô bỏ trống, và DB không bị lưu chuỗi `"   "`.
::::

## 2. Form DTO thay vì bind thẳng entity

**Ý chính:** binder chép **mọi** tham số khớp tên field. Bind thẳng entity thì client sửa được cả cột không có trên form (`role`, `passwordHash`). Form DTO chỉ chứa field người dùng được phép gửi.

Lỗi này có tên là **mass assignment** (gán hàng loạt): ứng dụng nhận nguyên object từ request rồi lưu, không lọc field nào. Form HTML không có ô `role` không có nghĩa là request không có `role`; ai cũng thêm được bằng DevTools hay `curl`.

Giáo trình bind thẳng entity `User` trong mọi lab. Lab của mình dùng `RegisterForm` (email, họ tên, mật khẩu, nhập lại mật khẩu) và `UserForm` cho trang admin (họ tên, số điện thoại, vai trò). Test `registerIgnoresInjectedRole` gửi thêm `role=ADMIN` khi đăng ký: user tạo ra vẫn là `USER`, mật khẩu lưu dạng `{bcrypt}...`.

:::pitfall[Bind thẳng entity là mở cửa cho mass assignment]{level=mid}
`@ModelAttribute User user` rồi `userRepository.save(user)` cho phép client gửi `role=ADMIN`, `id=1` (ghi đè user khác), hay `passwordHash=...`. Đây là lỗi thuộc nhóm Broken Access Control của OWASP ([bài tấn công web](/posts/tan-cong-web-va-owasp-top-10)).

Cách sửa: form DTO riêng cho từng màn hình, controller hoặc service chép từng field sang entity. Thêm vài dòng code, đổi lại entity không bao giờ nhận dữ liệu thô từ request.
:::

:::pitfall[setAllowedFields không chặn được constructor binding]{level=senior}
Cách "vá" hay gặp là giữ entity và gọi `binder.setAllowedFields("fullName", "phone")`. Mình chạy thử trên Spring Boot 3.5.9 với entity `AppUser` có đúng một constructor public `(email, passwordHash, fullName, role)`: gửi `role=ADMIN&passwordHash=x` thì **cả hai vẫn vào object**, vì Spring 6.1+ truyền tham số qua constructor, và danh sách cho phép chỉ lọc phần gọi setter. Với một class chỉ có setter, cùng cấu hình thì `role` bị chặn đúng.

Bài học: danh sách cho phép là lớp phòng thủ phụ, dễ vô hiệu khi ai đó thêm constructor. Form DTO là cách chắc chắn.
:::

## 3. Bean Validation: spec và implementation

**Ý chính:** Jakarta Bean Validation là bộ quy tắc chung (annotation `@NotBlank`, `@Email`, API `Validator`); Hibernate Validator là thư viện cài đặt nó. Thêm `spring-boot-starter-validation` là đủ.

Giáo trình đặt câu hỏi "dùng Hibernate Validator hay Jakarta Validation, chọn một" và thêm tay `hibernate-validator:8.0.1.Final`. Cả hai ý đều lệch.

:::pitfall[Hibernate Validator không phải lựa chọn thay cho Bean Validation]{level=junior}
Code của bạn import `jakarta.validation.constraints.*` (spec), còn lúc chạy cần một implementation, và Hibernate Validator là implementation tham chiếu. Không có "chọn một": bạn dùng API của spec, thư viện kia chạy bên dưới.

`spring-boot-starter-validation` kéo Hibernate Validator đúng version Boot đã thử cùng. Tự ghi version là tự nhận việc giữ nó khớp với Spring. Chỉ import `org.hibernate.validator.constraints.*` khi cần annotation riêng của Hibernate như `@URL`, `@Range`.
:::

::::deep[Bảng các annotation hay dùng]
| Annotation | Kiểm gì | Ghi chú |
| --- | --- | --- |
| `@NotNull` | khác `null` | chuỗi rỗng `""` vẫn qua |
| `@NotEmpty` | khác `null`, độ dài > 0 | `"   "` vẫn qua |
| `@NotBlank` | có ít nhất một ký tự không phải khoảng trắng | dùng cho chuỗi nhập tay |
| `@Size(min, max)` | độ dài chuỗi, số phần tử collection | `null` coi là hợp lệ |
| `@Email` | dạng email | `a@b` vẫn qua; kiểm thật bằng email xác nhận |
| `@Pattern(regexp)` | khớp regex cả chuỗi | `null` coi là hợp lệ |
| `@Min`, `@Max`, `@Positive` | số | |
| `@Past`, `@Future` | ngày giờ | |

Hầu hết ràng buộc coi `null` là hợp lệ, để bạn ghép tự do: `@NotBlank @Size(max = 100)`.
::::


`@Valid` (của spec) bảo Spring validate tham số đó, và đi sâu vào object con. `@Validated` (của Spring) làm việc tương tự nhưng nhận **group**, ví dụ group `OnCreate` bắt buộc mật khẩu, group `OnUpdate` thì không.

:::tradeoff[Validate ở trình duyệt hay ở server]{level=junior}
- **Trình duyệt** (`required`, `maxlength`, `type="email"`, JavaScript): phản hồi tức thì, đỡ một vòng request. Nhưng ai cũng tắt được hoặc gửi request bằng `curl`.
- **Server** (Bean Validation): là chốt chặn duy nhất đáng tin, và là nơi kiểm được thứ cần dữ liệu (email đã tồn tại).
- Làm cả hai: trình duyệt cho trải nghiệm, server cho đúng. Không bao giờ chỉ ở trình duyệt.
:::

## 4. BindingResult và thứ tự tham số

**Ý chính:** `BindingResult` gắn với tham số **đứng ngay trước nó**. Có nó thì Spring để controller tự xử lý lỗi; thiếu hoặc đặt sai chỗ thì Spring ném exception, người dùng nhận trang lỗi 400.

```java
@PostMapping("/register")
String register(@Valid @ModelAttribute("form") RegisterForm form, BindingResult result,
                RedirectAttributes ra) {
    if (result.hasErrors()) return "auth/register";   // render lại: giữ dữ liệu đã nhập + lỗi
    users.save(new AppUser(form.getEmail(), encoder.encode(form.getPassword()),
                           form.getFullName(), Role.USER));
    ra.addFlashAttribute("message", "Đăng ký thành công, mời đăng nhập");
    return "redirect:/login";                         // PRG
}
```

Khi có lỗi, controller trả lại **tên view**, không redirect: object `form` và `BindingResult` vẫn nằm trong model, nên view điền lại các ô đã nhập và in lỗi. Redirect lúc này sẽ làm mất cả hai.

:::pitfall[BindingResult đặt sai chỗ thì handler không chạy]{level=mid}
Giáo trình đặt đúng thứ tự nhưng không nói lý do. Mình chạy thử handler `(@Valid UserForm form, Model model, BindingResult result)`: gửi form thiếu họ tên thì handler **không được gọi**, Spring ném `MethodArgumentNotValidException` và trả **400**. Đổi lại `(@Valid UserForm form, BindingResult result)` thì handler chạy, thấy 2 lỗi.

Lý do: Spring ghép mỗi `BindingResult` với tham số model attribute ngay trước nó. Form có hai object (`@ModelAttribute a, BindingResult ra, @ModelAttribute b, BindingResult rb`) cũng theo quy tắc đó.
:::

## 5. Hiện lỗi trên view

**Ý chính:** Thymeleaf đọc `BindingResult` qua `th:object`, `th:field`, `th:errors` và `#fields`. Lỗi gắn với field thì in dưới ô đó; lỗi mức object (global error) in ở đầu form.

```html
<form th:action="@{/register}" th:object="${form}" method="post">
  <div th:if="${#fields.hasGlobalErrors()}" th:each="e : ${#fields.globalErrors()}" th:text="${e}"></div>

  <input th:field="*{email}" class="form-control" th:errorclass="is-invalid">
  <div class="invalid-feedback" th:errors="*{email}"></div>

  <input type="password" th:field="*{password}" class="form-control" th:errorclass="is-invalid">
  <div class="invalid-feedback" th:errors="*{password}"></div>
  <button>Đăng ký</button>
</form>
```

- `th:field="*{email}"` sinh `id`, `name`, `value` từ object, nên sau khi lỗi ô vẫn giữ giá trị đã nhập. Với ô password, Thymeleaf cố ý không điền lại giá trị.
- `th:errorclass="is-invalid"` thêm class của Bootstrap khi field có lỗi; `invalid-feedback` của Bootstrap chỉ hiện khi đứng sau ô có `is-invalid`.
- `th:action="@{...}"` với `method="post"` tự chèn ô ẩn `_csrf` khi có Spring Security. Form tự viết `action` bằng chuỗi thô sẽ thiếu token và bị 403.

::::deep[Bản JSP tương đương (form:form, form:errors)]
Giáo trình dùng JSP với thư viện thẻ của Spring. Cùng form đó:

```jsp
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>
<form:form action="/register" method="post" modelAttribute="form">
  <form:errors cssClass="alert alert-danger" element="div"/>          <%-- global errors --%>
  <form:input path="email" cssClass="form-control" cssErrorClass="form-control is-invalid"/>
  <form:errors path="email" cssClass="invalid-feedback"/>
  <form:password path="password" cssClass="form-control" cssErrorClass="form-control is-invalid"/>
  <form:errors path="password" cssClass="invalid-feedback"/>
  <button>Đăng ký</button>
</form:form>
```

Ánh xạ: `modelAttribute` ↔ `th:object`, `path` ↔ `th:field`, `form:errors path` ↔ `th:errors`, `cssErrorClass` ↔ `th:errorclass`. `<form:form>` cũng tự thêm ô `_csrf`. Cách giáo trình dùng `<spring:bind>` để lấy trạng thái lỗi rồi tự ghép class chạy được, nhưng `cssErrorClass` gọn hơn. Vì sao Spring Boot nghiêng về Thymeleaf hơn JSP thì xem [phần 2](/posts/spring-mvc-dispatcherservlet-va-view).
::::

## 6. Custom validator: mức field và mức class

**Ý chính:** viết một annotation có `@Constraint(validatedBy = ...)` và một class `ConstraintValidator`. Đặt trên field để kiểm một giá trị; đặt trên class để so nhiều field với nhau.

Form đăng ký cần hai quy tắc không có sẵn: email chưa được dùng, và hai ô mật khẩu khớp nhau. Test `registerShowsFieldAndClassLevelErrors` gửi email đã có, họ tên 2 ký tự, mật khẩu ngắn, nhập lại sai: trang trả 200, view `auth/register`, có lỗi ở cả bốn field, và hiện câu "Email đã được dùng".

```java
@PasswordsMatch                       // mức class: thấy cả object
public class RegisterForm {
    @NotBlank @Email @UniqueEmail     // mức field: chỉ thấy một chuỗi
    private String email;
    // fullName, password, confirmPassword...
}
```

- **Mức field** (`@UniqueEmail`): Spring tạo validator như một bean, nên constructor inject được `UserRepository`.
- **Mức class** (`@PasswordsMatch`): lỗi mặc định là global error. Gọi `addPropertyNode("confirmPassword")` để gắn lỗi vào ô nhập lại, hiện ngay dưới ô đó.

::::deep[Code đầy đủ của hai validator]
```java
@Target(ElementType.FIELD) @Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = UniqueEmailValidator.class)
public @interface UniqueEmail {
    String message() default "Email đã được dùng";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

public class UniqueEmailValidator implements ConstraintValidator<UniqueEmail, String> {
    private final UserRepository users;
    public UniqueEmailValidator(UserRepository users) { this.users = users; }  // Spring inject
    @Override public boolean isValid(String email, ConstraintValidatorContext ctx) {
        return email == null || !users.existsByEmailIgnoreCase(email);        // null để @NotBlank lo
    }
}

@Target(ElementType.TYPE) @Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = PasswordsMatchValidator.class)
public @interface PasswordsMatch {
    String message() default "Mật khẩu nhập lại không khớp";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

public class PasswordsMatchValidator implements ConstraintValidator<PasswordsMatch, RegisterForm> {
    @Override public boolean isValid(RegisterForm f, ConstraintValidatorContext ctx) {
        if (f.getPassword() == null || f.getPassword().equals(f.getConfirmPassword())) return true;
        ctx.disableDefaultConstraintViolation();                 // bỏ global error mặc định
        ctx.buildConstraintViolationWithTemplate(ctx.getDefaultConstraintMessageTemplate())
           .addPropertyNode("confirmPassword").addConstraintViolation();
        return false;
    }
}
```

Validator inject repository chỉ chạy được khi do Spring tạo (`LocalValidatorFactoryBean`). Nếu đặt `@UniqueEmail` lên **entity**, Hibernate cũng validate entity trước khi insert, thường bằng validator factory riêng không qua Spring, và constructor cần tham số sẽ hỏng. Giữ loại validator này trên DTO.
::::

:::pitfall[@UniqueEmail không thay được unique constraint]{level=mid}
Hai người đăng ký cùng email cùng lúc: cả hai validator đều chạy `exists` khi chưa ai insert, cả hai thấy "chưa có", cả hai được lưu. Validator chỉ cho thông báo đẹp trong trường hợp thường.

Cột `email` vẫn phải `unique = true` (lab có sẵn). Bắt `DataIntegrityViolationException` khi lưu và đổi thành lỗi field: `result.rejectValue("email", "duplicate", "Email đã được dùng")` rồi render lại form. So sánh email nên không phân biệt hoa thường ở cả hai chỗ (lab dùng `existsByEmailIgnoreCase`; DB nên lưu email đã `lower()`).
:::

:::tradeoff[Kiểm tra email trùng trong validator hay trong service]{level=senior}
- **Validator**: lỗi hiện cùng lúc với các lỗi khác, code controller gọn. Nhưng validation gọi DB, chạy lại mỗi lần validate object đó, và dễ bị dùng nhầm ở nơi khác (ví dụ form sửa user, nơi email của chính mình bị coi là "trùng").
- **Service**: quy tắc nghiệp vụ nằm cùng chỗ với lệnh lưu, dễ test, dùng chung cho form, REST và batch. Controller phải tự đổi exception thành lỗi field.
- Thực tế: kiểm định dạng bằng annotation, kiểm quy tắc cần dữ liệu ở service, và để unique constraint làm chốt cuối.
:::

## 7. Độ dài chuỗi: @Size, varchar(255) và kiểu text

**Ý chính:** Hibernate mặc định tạo cột `varchar(255)` cho `String`. Giới hạn trong `@Size` của form phải khớp với độ dài cột, không thì chuỗi dài lọt qua validation và vỡ ở DB thành lỗi 500.

- Mô tả sản phẩm dài vài nghìn ký tự: giáo trình dùng `@Column(columnDefinition = "MEDIUMTEXT")`. Chạy được trên MySQL nhưng gắn chặt code với MySQL (H2 trong test, PostgreSQL đều không có `MEDIUMTEXT`).
- Trung lập hơn: `@Column(length = 10_000)` để Hibernate chọn kiểu theo dialect, hoặc `@Lob` (lab dùng cách này). Tốt nhất là schema do migration (Flyway) quản lý, entity chỉ mô tả ([ORM và JPA](/posts/orm-va-jpa)).
- Form DTO đặt `@Size(max = 10_000)` cùng con số. Hai nơi giữ cùng một hằng số thì sửa một chỗ.

## 8. Lab: CRUD user trong trang admin

**Ý chính:** danh sách có phân trang, trang sửa dùng form DTO và kèm upload avatar, cập nhật xong redirect kèm flash message, xoá bằng POST có CSRF.

Đề (viết lại từ giáo trình): trang admin có danh sách user, xem chi tiết, sửa (họ tên, số điện thoại, vai trò, avatar), xoá. Giáo trình làm từng màn bằng JSP, bind entity, xoá qua link GET `/admin/user/delete/{id}`, cập nhật bằng cách lấy entity rồi chép tay từng field.

| Việc | Giáo trình | Lab |
| --- | --- | --- |
| Object nhận form | entity `User` | `UserForm` (không có email, mật khẩu) |
| Sau khi lưu | redirect | redirect + flash `message` |
| Xoá | GET hoặc form không rõ method | `POST /admin/users/{id}/delete` + CSRF |
| Danh sách | `findAll()` | `Pageable`, 10 dòng/trang |
| Không tìm thấy | `null` → lỗi 500 | `NotFoundException` → trang 404 |

Test `deleteUserNeedsPostAndAdmin`: `GET .../delete` trả **405**, `POST` thiếu CSRF trả **403**, `POST` có CSRF thì redirect về `/admin/users` và user biến mất. Test `checkoutFormValidated` cho thấy record (`CheckoutForm`) cũng làm form DTO được: thiếu tên người nhận và số điện thoại sai thì render lại `cart/checkout` với lỗi ở hai field đó.

::::deep[Lời giải: AdminUserController]
```java
@Controller
@RequestMapping("/admin/users")
public class AdminUserController {
    private final UserRepository users; private final FileStorageService storage;
    public AdminUserController(UserRepository users, FileStorageService storage) {
        this.users = users; this.storage = storage;
    }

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

    private AppUser find(Long id) {
        return users.findById(id).orElseThrow(() -> new NotFoundException("user " + id));
    }
}
```

Nút xoá trong danh sách là một form nhỏ, `th:action` tự chèn CSRF:

```html
<form th:action="@{/admin/users/{id}/delete(id=${u.id})}" method="post"
      onsubmit="return confirm('Xoá user này?')"><button>Xoá</button></form>
```

Upload avatar trong form này được giải thích ở [phần 6](/posts/upload-file-spring-mvc).
::::

:::pitfall[save() với id lấy từ form là upsert ghi đè cả cột không có trên form]{level=mid}
`save()` của Spring Data: entity chưa có id thì `persist` (insert), có id thì `merge` (chép **toàn bộ** trạng thái object vào bản trong DB). Bind entity có ô ẩn `id` rồi `save()` thì mọi field không có trên form (mật khẩu, ngày tạo) bị ghi thành `null`. Đổi id trong ô ẩn là sửa được user khác.

Cách đúng như lab: lấy id từ path, `findById`, chép từng field từ DTO sang entity đã tải. Trong một method `@Transactional`, dirty checking tự ghi thay đổi, không cần gọi `save()`.
:::

:::pitfall[Xoá bằng link GET]{level=junior}
Link `<a href="/admin/user/delete/5">` là request GET có tác dụng phụ. Trình duyệt prefetch, crawler, hay một thẻ `<img src=...>` trên trang lạ đều kích hoạt được nó, và CSRF token không bảo vệ GET. Thao tác đổi dữ liệu dùng POST (hoặc DELETE qua JavaScript), có CSRF, và hỏi xác nhận trên giao diện.
:::

**PRG** (Post/Redirect/Get): sau POST thành công, trả `redirect:` để trình duyệt GET trang mới. Nhấn F5 sau đó chỉ tải lại trang GET, không gửi lại form. Flash attribute là dữ liệu sống qua đúng một lần redirect: Spring giữ nó trong session, đưa vào model của request kế tiếp rồi xoá.

Senior sẽ làm thêm: chuyển logic cập nhật vào service `@Transactional` (controller chỉ đọc form và chọn view); không cho admin tự hạ quyền chính mình hay xoá admin cuối cùng; xoá mềm (soft delete) thay vì xoá cứng khi user đã có đơn hàng ([xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan)); xoá file avatar cũ sau khi commit.

Đã chạy: các test nhắc ở trên (23/23 trong `ShopTests`), cùng ba thí nghiệm riêng về thứ tự `BindingResult`, lỗi `typeMismatch` và `setAllowedFields` với constructor binding, trên Spring Boot 3.5.9, JDK 21, H2. Chưa chạy: bản JSP, và `messages.properties`.

## Ghi nhớ

- Kể được các bước từ chuỗi `name=value` tới object đã validate, và phân biệt lỗi binding với lỗi validation.
- Giải thích được vì sao form DTO an toàn hơn entity cộng `setAllowedFields`.
- Biết `BindingResult` phải đứng ở đâu và chuyện gì xảy ra nếu thiếu.
- Viết được validator mức class gắn lỗi vào một field cụ thể.
- Biết vì sao vẫn cần unique constraint dù đã có `@UniqueEmail`, và vì sao sau POST phải redirect.

## Câu hỏi phỏng vấn

### Junior

:::interview[Bean Validation và Hibernate Validator khác nhau thế nào?]{level=junior}
**Bean Validation (Jakarta Validation) là spec gồm annotation và API; Hibernate Validator là implementation tham chiếu của spec đó.**

Code import `jakarta.validation.*`; lúc chạy Hibernate Validator làm việc kiểm. Trong Spring Boot, `spring-boot-starter-validation` mang nó vào với version đã quản lý sẵn.
:::

:::interview[@NotNull, @NotEmpty và @NotBlank khác nhau ra sao?]{level=junior}
**`@NotNull` chỉ cấm `null`; `@NotEmpty` cấm thêm chuỗi hoặc collection rỗng; `@NotBlank` cấm thêm chuỗi chỉ có khoảng trắng.**

Ô nhập tay dùng `@NotBlank`. Ngoài ra `@Size`, `@Pattern`, `@Email` coi `null` là hợp lệ, nên thường ghép với một ràng buộc "not".
:::

:::interview[Vì sao sau khi submit form thành công nên redirect thay vì trả view?]{level=junior}
**Để F5 không gửi lại POST (đặt hàng hai lần, tạo user hai lần); đó là mẫu Post/Redirect/Get.**

Thông báo "đã lưu" truyền qua flash attribute, sống đúng một lần redirect. Khi form có lỗi thì ngược lại: trả view trực tiếp để giữ dữ liệu đã nhập và lỗi.
:::

### Mid

:::interview[Chuyện gì xảy ra nếu bỏ BindingResult khỏi handler có @Valid @ModelAttribute?]{level=mid}
**Handler không chạy; Spring ném `MethodArgumentNotValidException` (một loại `BindException`) và mặc định trả 400.**

`BindingResult` phải đứng ngay sau tham số mà nó thuộc về. Có nó thì controller tự quyết: render lại form với lỗi. Trong REST, thường để exception bay ra và `@ControllerAdvice` đổi thành JSON lỗi.
:::

:::interview[Mass assignment là gì và phòng thế nào trong Spring MVC?]{level=mid}
**Là khi ứng dụng bind mọi tham số request vào object rồi lưu, nên client sửa được field không có trên form như `role`, `id`; phòng bằng form DTO chỉ chứa field được phép.**

`@InitBinder` với `setAllowedFields` là lớp phụ: mình đã thử, nó không chặn tham số đi qua constructor binding (Spring 6.1+). Chép từ DTO sang entity bằng code tường minh, kiểm quyền ở service.
:::

:::interview[Làm sao viết validator kiểm hai field khớp nhau và hiện lỗi dưới đúng ô?]{level=mid}
**Viết constraint mức class (`@Target(TYPE)`), trong `isValid` tắt violation mặc định và tạo violation mới với `addPropertyNode("confirmPassword")`.**

Không gắn property node thì lỗi là global error, chỉ hiện được ở đầu form. Validator mức field không làm được việc này vì chỉ thấy một giá trị.
:::

:::interview[@Valid và @Validated khác nhau thế nào?]{level=mid}
**`@Valid` thuộc spec, validate object và đi sâu vào object con; `@Validated` của Spring nhận thêm validation group, và đặt trên class để bật method validation.**

Ví dụ group: tạo user bắt buộc mật khẩu, sửa user thì không. Nhiều đội tránh group vì khó đọc và tách thành hai DTO riêng cho tạo và sửa.
:::

### Senior

:::interview[Đã có validator kiểm email trùng, có cần unique constraint không?]{level=senior}
**Có. Validator đọc rồi mới ghi, nên hai request đồng thời cùng thấy "chưa có" và cùng insert; chỉ unique constraint trong DB chặn được.**

Bắt `DataIntegrityViolationException` (hoặc kiểm tên constraint) và đổi thành lỗi field. Validator vẫn hữu ích cho trường hợp thường vì cho thông báo đẹp cùng lúc với lỗi khác. Chuẩn hoá email về chữ thường trước khi so ở cả hai lớp.
:::

:::interview[Review đoạn: @PostMapping update(@ModelAttribute User user) { repo.save(user); }. Bạn góp ý gì?]{level=senior}
**Ba vấn đề: mass assignment (client sửa `role`, `id`), `save` là merge nên các cột không có trên form bị ghi `null`, và không có validation hay kiểm quyền.**

Sửa: `UserForm` với `@Valid` + `BindingResult`, id lấy từ path, `findById` rồi chép từng field trong service `@Transactional`, kiểm người sửa có quyền với user đó, xong redirect kèm flash message.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| data binding | /ˈdeɪ.tə ˈbaɪn.dɪŋ/ | chép tham số request vào object | "Data binding turns request parameters into a typed form object." |
| type mismatch | /taɪp ˈmɪs.mætʃ/ | sai kiểu khi đổi | "A type mismatch is a binding error, not a validation error." |
| mass assignment | /mæs əˈsaɪn.mənt/ | gán hàng loạt field | "Binding the entity directly opens the door to mass assignment." |
| form object / DTO | /fɔːrm ˈɑːb.dʒekt/ | object riêng cho form | "Each screen gets its own form object with only the editable fields." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "I wrote a class-level constraint to compare the two passwords." |
| reference implementation | /ˈref.ɚ.əns ˌɪm.plə.menˈteɪ.ʃən/ | bản cài đặt tham chiếu | "Hibernate Validator is the reference implementation of Bean Validation." |
| global error | /ˈɡloʊ.bəl ˈer.ɚ/ | lỗi mức object | "Without a property node, the error shows up as a global error." |
| Post/Redirect/Get | /poʊst ˌriː.dəˈrekt ɡet/ | mẫu redirect sau POST | "Post/Redirect/Get stops the browser from resubmitting the form on refresh." |
| flash attribute | /flæʃ ˈæt.rɪ.bjuːt/ | dữ liệu sống qua một redirect | "The success message travels as a flash attribute." |
| upsert | /ˈʌp.sɝːt/ | insert hoặc update | "save() is effectively an upsert: persist when new, merge otherwise." |

---

Ghi chép dựa trên tài liệu khoá học của Hỏi Dân IT, viết lại và bổ sung theo cách hiểu của mình.
