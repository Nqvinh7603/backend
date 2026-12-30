---
title: Ôn Spring và web
goal: Kể được đường đi của một request, và từ đó trả lời tám câu hỏi Spring hay gặp.
minutes: 30
---

Bạn không cần nhớ hết annotation của Spring. Hầu hết request đều đi qua các bước giống nhau: Spring Security, controller, service, repository, database. Nhớ thứ tự này, bạn sẽ biết mỗi câu hỏi thuộc bước nào.

## Đường đi của một request trong Spring Boot

**Khi kể đường đi của một request, hãy nói mỗi bước làm gì, đừng chỉ đọc tên annotation.**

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

> Spring Security kiểm tra chữ ký và hạn của token. Controller đổi JSON thành DTO, object chỉ chứa dữ liệu, và kiểm tra nó. Service kiểm tra ngày và nhóm chi, rồi gọi `save`. Hàm này mở transaction, Hibernate gửi câu `INSERT`, rồi em trả 201 kèm DTO. Từ controller trở vào, có exception thì `@RestControllerAdvice` đổi nó thành ProblemDetail, dạng JSON báo lỗi chuẩn.

Ví dụ với `@Service`, hãy nói "Spring thấy nó thì tạo một object và đưa cho controller cần tới".

## Câu hỏi về mã 401, 403, 404, mật khẩu và gửi lại request

**Mã trạng thái cho biết request dừng vì lý do gì, còn method cho biết gửi lại có an toàn không.**

"401, 403, 404 khác nhau thế nào?" ([Dữ liệu của ai người nấy xem](https://steelreed.com/learn/du-lieu-cua-ai-nguoi-nay-xem/))

| Mã | Nghĩa là |
| --- | --- |
| 401 | Chưa biết người gọi là ai |
| 403 | Đã biết, nhưng không có quyền |
| 404 | Không tìm thấy. Xem khoản chi của người khác cũng nhận mã này, để không lộ là nó tồn tại |

"Lưu mật khẩu thế nào?" Chỉ lưu hash BCrypt, không tính ngược lại được. Mỗi mật khẩu có phần ngẫu nhiên riêng (salt), và BCrypt cố ý chạy chậm để dò rất lâu. ([Đăng ký và mật khẩu](https://steelreed.com/learn/dang-ky-va-mat-khau/))

"Mạng chập chờn, gửi lại request có sao không?" `GET` chỉ đọc nên không sao. `PUT`, `DELETE` gửi lại thì dữ liệu vẫn như gửi một lần, gọi là idempotent. `POST` có thể tạo hai khoản chi. ([Web chạy thế nào](https://steelreed.com/learn/web-chay-the-nao/))

Đừng nói "JWT được mã hoá". Nó thường chỉ được ký: ai cũng đọc được, nhưng sửa một chữ thì chữ ký không còn khớp.

## Câu hỏi về dependency injection và @Transactional

**Spring tạo các object, truyền chúng cho nhau, và bọc thêm một object bên ngoài để mở và commit transaction.**

"Dependency injection là gì, sao nhận qua constructor?" Class nhận object nó cần từ bên ngoài, không tự `new`. Qua constructor thì thiếu một thứ là không tạo được object, và test truyền được object giả vào. ([Dependency injection](https://steelreed.com/learn/dependency-injection/))

"Spring và Spring Boot khác nhau thế nào?" Spring tạo và truyền object, kèm thư viện cho web và dữ liệu. Spring Boot tự cấu hình theo thư viện bạn đã thêm, và có sẵn web server. ([Spring Boot đầu tiên](https://steelreed.com/learn/spring-boot-dau-tien/))

"`@Transactional` có lúc nào không có tác dụng?" Có, khi một hàm gọi hàm có `@Transactional` trong cùng class. Lời gọi qua `this` không đi qua object bọc ngoài (proxy), nên annotation đó bị bỏ qua. Mặc định `@Transactional` cũng chỉ rollback với unchecked exception. ([Transactional](https://steelreed.com/learn/transactional/))

## Câu hỏi về N+1, entity và DTO

**Lấy dữ liệu liên quan trong cùng một câu SQL để tránh N+1, và trả DTO để không lộ trường của entity.**

"N+1 là gì?" Một câu SQL lấy N dòng, rồi mỗi dòng lại chạy thêm một câu để lấy dữ liệu liên quan. Sửa bằng `@EntityGraph` hoặc `JOIN FETCH`. ([Quan hệ và N+1](https://steelreed.com/learn/quan-he-va-n-plus-1/))

"Vì sao không trả thẳng entity?" Trường của entity ứng với cột của bảng, thêm trường nào là lộ trường đó ra JSON. DTO chỉ chứa những trường bạn chọn. ([DTO và validation](https://steelreed.com/learn/dto-va-validation/))

## Tự làm

1. Vẽ lại hình trên giấy, kèm mã trạng thái, không nhìn.
2. Mở code Sổ chi tiêu và chỉ đúng class của từng bước.
3. Trả lời thành tiếng tám câu trong ngoặc kép.
4. Làm thêm ở các chủ đề [Spring Boot](https://steelreed.com/interview/spring-boot/), [Web & REST](https://steelreed.com/interview/web-api/), [JPA](https://steelreed.com/interview/jpa-hibernate/) và [Security](https://steelreed.com/interview/security/).

Kể được đường đi của `POST /api/expenses` trong 90 giây là đạt.

## Tự kiểm tra

::::deep[Service có một trường `private Long currentUserId` để nhớ ai đang gọi. Chuyện gì xảy ra khi có hai người dùng cùng lúc?]
Mặc định Spring chỉ tạo **một** object service cho cả ứng dụng, nên hai request dùng chung trường đó. Người này có thể thấy dữ liệu của người kia.
::::

::::deep[Vì sao phần kiểm tra dữ liệu ở trình duyệt không thay được `@Valid`?]
Ai cũng gọi thẳng được API bằng `curl`, không cần qua trang web.
::::

::::deep[Trả 200 kèm dòng "có lỗi" trong JSON thì có hại gì?]
Chương trình gọi API nhìn mã trạng thái trước. Thấy 200, nó coi như đã xong.
::::

## Khi phỏng vấn hỏi

:::interview[Chuyện gì xảy ra từ lúc client gửi POST /api/expenses tới lúc nhận kết quả?]{level=junior}
**Request qua Spring Security, tới controller, service, repository, xuống PostgreSQL, rồi quay lại thành 201 và một DTO.**

Token sai thì dừng ở 401, dữ liệu sai thì 400. Request này chỉ ghi một lần, trong transaction của `save`. Hàm ghi nhiều lần, như gộp nhóm, thì cần `@Transactional` ở service để lỗi giữa chừng không để lại dữ liệu dở dang.
:::
