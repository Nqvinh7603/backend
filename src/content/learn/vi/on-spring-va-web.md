---
title: Ôn Spring và web
goal: Kể được đường đi của một request, và từ đó trả lời tám câu hỏi Spring hay gặp.
minutes: 30
---

Spring có rất nhiều annotation, không ai nhớ hết. Thứ cần nhớ là một request đi qua những đâu. Mỗi câu hỏi bên dưới nằm ở một trạm trên đường đó.

## Nói dễ hiểu

Hình dung một bộ hồ sơ đi qua các quầy: quầy đầu xem giấy tuỳ thân, quầy sau xem đã điền đủ chưa, rồi xử lý, rồi cất kho. Hồ sơ bị trả lại ở mỗi quầy vì một lý do khác. Với request, lý do đó là **mã trạng thái**.

## Viết thử

Kể thành tiếng đường đi của `POST /api/expenses`, rồi so với sơ đồ:

```mermaid
flowchart TD
    A["Request qua HTTPS"] --> B["Spring Security: token hợp lệ?"]
    B -->|"không"| X["401"]
    B --> C["Controller: JSON thành DTO, @Valid"]
    C -->|"sai dữ liệu"| Y["400"]
    C --> D["Service: luật, tìm nhóm chi"]
    D -->|"sai luật"| Y
    D --> E["Repository: mở transaction, chạy SQL"]
    E --> F["PostgreSQL"]
    F --> G["201 và DTO trả về"]
```

Lời kể mẫu: "Spring Security kiểm tra chữ ký và hạn của token. Controller nhận JSON thành DTO và kiểm tra dữ liệu. Service kiểm tra ngày và nhóm chi, rồi gọi `save`. Hàm này mở transaction, Hibernate gửi câu `INSERT`, rồi em trả 201 kèm DTO. Từ controller trở vào, có exception thì `@RestControllerAdvice` đổi nó thành ProblemDetail."

## Bên trong máy

### Ý 1: mã trạng thái cho biết request dừng ở đâu

**401, 403, 404 khác nhau thế nào?** 401: chưa biết bạn là ai. 403: biết rồi, nhưng bạn không được phép. 404: không có thứ đó. Xem khoản chi của người khác thì dự án trả 404, để không lộ ra là nó tồn tại. ([Dữ liệu của ai người nấy xem](https://steelreed.com/learn/du-lieu-cua-ai-nguoi-nay-xem/))

**Mạng chập chờn, gửi lại request có sao không?** `GET` chỉ đọc nên không sao. `PUT`, `DELETE` gửi lại thì dữ liệu cuối cùng vẫn như gửi một lần. `POST` thì có thể thành hai khoản chi. ([Web chạy thế nào](https://steelreed.com/learn/web-chay-the-nao/))

### Ý 2: Spring tạo object và nối chúng lại

**Dependency injection là gì, vì sao nhận qua constructor?** Class nhận thứ nó cần từ ngoài vào, không tự `new`. Nhận qua constructor thì thiếu là không tạo được, và test đưa đồ giả vào được. ([Dependency injection](https://steelreed.com/learn/dependency-injection/))

**Spring và Spring Boot khác nhau thế nào?** Spring tạo và nối object, kèm các thư viện web, dữ liệu. Spring Boot nhìn thư viện bạn đã thêm rồi cấu hình sẵn, có luôn server bên trong. ([Spring Boot đầu tiên](https://steelreed.com/learn/spring-boot-dau-tien/))

### Ý 3: có một lớp đứng giữa nơi gọi và object của bạn

**`@Transactional` có lúc nào không chạy?** Có: khi một hàm gọi hàm khác **trong cùng class**. Transaction do một object đại diện (proxy) đứng ngoài mở và chốt, mà gọi qua `this` thì không đi qua nó. Mặc định, nó cũng chỉ rollback với unchecked exception. ([Transactional](https://steelreed.com/learn/transactional/))

### Ý 4: JPA đổi object thành SQL, và bạn phải nhìn câu SQL đó

**N+1 là gì?** Một câu lấy danh sách, rồi từng dòng có thể kéo thêm một câu để lấy thứ liên quan. Chữa bằng cách lấy cả hai trong một câu, như `@EntityGraph` hoặc `JOIN FETCH`. ([Quan hệ và N+1](https://steelreed.com/learn/quan-he-va-n-plus-1/))

### Ý 5: chỉ giữ và chỉ đưa ra thứ cần thiết

**Vì sao không trả thẳng entity?** Vì entity đi theo bảng, còn API là lời hứa với người gọi. Trả entity là lộ cột mới thêm. ([DTO và validation](https://steelreed.com/learn/dto-va-validation/))

**Lưu mật khẩu thế nào?** Chỉ lưu hash BCrypt. Nó không đổi ngược lại được, mỗi người có một phần ngẫu nhiên riêng (salt), và cố ý chậm để dò rất tốn. ([Đăng ký và mật khẩu](https://steelreed.com/learn/dang-ky-va-mat-khau/))

## Chỗ hay sai

**Kể tên annotation thay cho việc nó làm.** Với `@Service`, hãy nói: "Spring thấy nó thì tạo một object và đưa cho controller cần tới".

**Nói JWT được mã hoá.** Token thường chỉ được **ký**: ai cũng đọc được nội dung, nhưng sửa một chữ là chữ ký sai. Đừng để bí mật trong đó.

## Tự làm

1. Vẽ lại sơ đồ trên giấy, kèm mã trạng thái, không nhìn.
2. Mở code Sổ chi tiêu và chỉ đúng class của từng trạm.
3. Che phần trả lời, nói cả tám câu.
4. Làm thêm ở các chủ đề [Spring Boot](https://steelreed.com/interview/spring-boot/), [Web & REST](https://steelreed.com/interview/web-api/), [JPA](https://steelreed.com/interview/jpa-hibernate/) và [Security](https://steelreed.com/interview/security/).

Bạn đã xong khi kể được đường đi của `POST /api/expenses` trong 90 giây.

## Tự kiểm tra

::::deep[Service có một trường `private Long currentUserId` để nhớ ai đang gọi. Chuyện gì xảy ra khi có hai người dùng cùng lúc?]
Mặc định Spring chỉ tạo **một** object service cho cả ứng dụng, nên hai request dùng chung trường đó. Người này có thể thấy dữ liệu của người kia.
::::

::::deep[Vì sao phần kiểm tra dữ liệu ở trình duyệt không thay được `@Valid`?]
Ai cũng gọi được API bằng `curl`, bỏ qua trang web.
::::

::::deep[Trả 200 kèm dòng "có lỗi" trong JSON thì có hại gì?]
Chương trình gọi API nhìn mã trạng thái trước. Thấy 200, nó coi như đã xong.
::::

## Khi phỏng vấn hỏi

:::interview[Chuyện gì xảy ra từ lúc client gửi POST /api/expenses tới lúc nhận kết quả?]{level=junior}
**Request qua Spring Security, tới controller, service, repository, xuống PostgreSQL, rồi quay lại thành 201 và một DTO.**

Token sai thì dừng ở 401, dữ liệu sai thì 400. Request này chỉ ghi một lần, trong transaction của `save`. Hàm ghi nhiều lần, như gộp nhóm, thì cần `@Transactional` ở service để lỗi giữa chừng không để lại dữ liệu dở dang.
:::
