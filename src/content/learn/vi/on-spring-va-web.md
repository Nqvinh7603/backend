---
title: Ôn Spring và web
goal: Kể được đường đi của một request, và từ đó trả lời tám câu hỏi Spring hay gặp.
minutes: 30
---

Spring có cả trăm annotation, và không ai nhớ hết. Nhưng mọi request đều đi một con đường gần giống nhau. Nhớ được con đường đó thì gặp câu hỏi nào bạn cũng biết nó nằm ở đoạn nào.

## Đường đi của một khoản chi

Kể thành tiếng chuyện gì xảy ra khi có người gửi `POST /api/expenses`, rồi so với hình:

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

Một lời kể ổn nghe như thế này:

> Spring Security kiểm tra chữ ký và hạn của token. Controller nhận JSON thành DTO và kiểm tra dữ liệu. Service kiểm tra ngày và nhóm chi, rồi gọi `save`. Hàm này mở transaction, Hibernate gửi câu `INSERT`, rồi em trả 201 kèm DTO. Từ controller trở vào, có exception thì `@RestControllerAdvice` đổi nó thành ProblemDetail.

Người nghe muốn biết mỗi thứ làm gì, nên đừng đọc tên annotation. Thay vì "em dùng `@Service`", hãy nói "Spring thấy nó thì tạo một object và đưa cho controller cần tới". Giờ đi lại từ đầu, dừng ở những chỗ hay bị hỏi.

## Ở cửa vào

"401, 403, 404 khác nhau thế nào?" 401 là chưa biết bạn là ai. 403 là biết rồi, nhưng bạn không được phép. 404 là không có thứ đó. Dự án của bạn trả 404 khi ai đó xem khoản chi của người khác, để không lộ ra là nó tồn tại. ([Dữ liệu của ai người nấy xem](https://steelreed.com/learn/du-lieu-cua-ai-nguoi-nay-xem/))

Nhắc tới token thì đừng nói "JWT được mã hoá". Nó thường chỉ được ký: ai cũng đọc được nội dung, sửa một chữ thì chữ ký sai.

"Lưu mật khẩu thế nào?" Chỉ lưu hash BCrypt. Nó không đổi ngược lại được, mỗi người có một phần ngẫu nhiên riêng (salt), và nó cố ý chậm để dò rất tốn. ([Đăng ký và mật khẩu](https://steelreed.com/learn/dang-ky-va-mat-khau/))

"Mạng chập chờn, gửi lại request có sao không?" `GET` chỉ đọc nên không sao. `PUT`, `DELETE` gửi lại thì dữ liệu cuối cùng vẫn như gửi một lần. `POST` thì có thể thành hai khoản chi. ([Web chạy thế nào](https://steelreed.com/learn/web-chay-the-nao/))

## Giữa các object

"Dependency injection là gì, sao nhận qua constructor?" Class nhận thứ nó cần từ ngoài vào, không tự `new`. Nhận qua constructor thì thiếu là không tạo được, và test đưa đồ giả vào được. ([Dependency injection](https://steelreed.com/learn/dependency-injection/))

"Spring và Spring Boot khác nhau thế nào?" Spring tạo và nối các object, kèm thư viện cho web và dữ liệu. Spring Boot nhìn những thư viện bạn đã thêm rồi cấu hình sẵn, có luôn server bên trong. ([Spring Boot đầu tiên](https://steelreed.com/learn/spring-boot-dau-tien/))

"`@Transactional` có lúc nào không chạy?" Có, khi một hàm gọi hàm khác trong cùng class. Transaction do một object đại diện (proxy) đứng ngoài mở và chốt, mà gọi qua `this` thì không đi qua nó. Mặc định nó cũng chỉ rollback với unchecked exception. ([Transactional](https://steelreed.com/learn/transactional/))

## Xuống database rồi quay lên

"N+1 là gì?" Một câu lấy danh sách, rồi từng dòng có thể kéo thêm một câu để lấy thứ liên quan. Chữa bằng cách lấy cả hai trong một câu, như `@EntityGraph` hoặc `JOIN FETCH`. ([Quan hệ và N+1](https://steelreed.com/learn/quan-he-va-n-plus-1/))

"Vì sao không trả thẳng entity?" Entity đi theo bảng, còn API là lời hứa với người gọi. Trả entity thì bảng thêm cột nào là lộ cột đó. ([DTO và validation](https://steelreed.com/learn/dto-va-validation/))

## Tự làm

1. Vẽ lại hình trên giấy, kèm mã trạng thái, không nhìn.
2. Mở code Sổ chi tiêu và chỉ đúng class của từng trạm.
3. Trả lời thành tiếng tám câu trong ngoặc kép.
4. Làm thêm ở các chủ đề [Spring Boot](https://steelreed.com/interview/spring-boot/), [Web & REST](https://steelreed.com/interview/web-api/), [JPA](https://steelreed.com/interview/jpa-hibernate/) và [Security](https://steelreed.com/interview/security/).

Kể được đường đi của `POST /api/expenses` trong 90 giây là đạt.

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
