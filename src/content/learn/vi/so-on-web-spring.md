---
title: "Sổ ôn: Web và Spring Boot"
goal: Kể lại được đường đi của một request, và tìm ra chỗ còn hổng.
minutes: 15
kind: sheet
---

Hầu hết khái niệm của chặng này là một bước xử lý request, từ lúc nó tới server đến khi có kết quả. Quên khái niệm nào thì xem nó nằm ở bước nào.

## Đường đi của một request trong Spring Boot

Người dùng bấm lưu một khoản chi. Che cột phải, tự kể mỗi bước làm gì.

| Bước | Làm gì |
| --- | --- |
| [Tomcat](https://steelreed.com/learn/web-chay-the-nao/) | Đọc byte từ mạng thành một request HTTP. |
| [Spring Security](https://steelreed.com/learn/dang-nhap-bang-jwt/) | Kiểm tra chữ ký và hạn của token. Không đạt thì trả 401, dừng ở đây. |
| [DispatcherServlet](https://steelreed.com/learn/spring-boot-dau-tien/) | Dựa vào HTTP method và đường dẫn để biết gọi hàm Java nào. |
| [Đọc dữ liệu vào](https://steelreed.com/learn/nhan-du-lieu-tu-request/) | Lấy id từ đường dẫn, đổi JSON trong body thành một DTO (object chỉ để nhận hoặc trả dữ liệu). |
| [Validation](https://steelreed.com/learn/dto-va-validation/) | Kiểm tra DTO. Sai thì trả 400, hàm của bạn không được gọi. |
| [Controller](https://steelreed.com/learn/ba-lop/) | Nhận request, gọi service, trả kết quả. Không chứa quy tắc nghiệp vụ. |
| [Service](https://steelreed.com/learn/ba-lop/) | Chứa quy tắc nghiệp vụ: ngày không ở tương lai, khoản chi phải là của người gọi. |
| [Transaction](https://steelreed.com/learn/transactional/) | Mở trước khi hàm có `@Transactional` chạy, commit khi hàm chạy xong. |
| [Repository](https://steelreed.com/learn/jpa-entity-va-repository/) | Đổi lời gọi hàm thành SQL, đổi các dòng thành object. |
| [Xử lý lỗi](https://steelreed.com/learn/tra-loi-dung-chuan/) | Quy định exception nào trả về mã lỗi nào, viết ở một chỗ. |

## Ý nghĩa các annotation trong controller

Spring đọc các annotation (chữ bắt đầu bằng `@`) để biết phải làm gì. Tự nói từng cái làm gì, rồi mới xem lời giải bên dưới.

```java
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @PutMapping("/{id}")
    public ExpenseResponse update(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request) {
        return expenseService.update(id, request);
    }
}
```

- `@RestController`: Spring tạo một object, và ghi kết quả của hàm vào body dưới dạng JSON.
- Constructor nhận `ExpenseService`: Spring tạo sẵn object này rồi truyền vào, gọi là [dependency injection](https://steelreed.com/learn/dependency-injection/).
- `@PutMapping`, `@PathVariable`, `@RequestBody`: method và đường dẫn nào gọi tới hàm này, và mỗi tham số lấy từ phần nào của request.
- `@Valid`: kiểm tra `request` trước khi chạy hàm. Quên nó thì ràng buộc trên DTO, như `@NotNull`, không được kiểm tra.

## Tìm nguyên nhân theo mã lỗi HTTP

| Lỗi | Nguyên nhân hay gặp | Xem trước ở |
| --- | --- | --- |
| Không kết nối được | App chưa chạy, hoặc sai cổng | Cửa sổ đang chạy app |
| 400 | Body sai kiểu, hoặc không qua validation | Tên trường trong câu trả lời |
| 401 | Thiếu token, token hết hạn hoặc sai chữ ký | Header `WWW-Authenticate` |
| 404 | Sai đường dẫn, hoặc khoản chi không phải của bạn | Đường dẫn và id |
| 405 | Đúng đường dẫn, sai method | HTTP method của request (`GET`, `POST`…) |
| 409 | Xung đột với dữ liệu đang có, như trùng tên nhóm | `detail` trong câu trả lời |
| 415 | Quên `Content-Type: application/json` | Header của request |
| 500 | Lỗi trong code hay database | Log của app, dòng đầu tiên có tên class của bạn |
| App không khởi động | Thiếu cấu hình, migration bị sửa, bảng không khớp với entity | Phần cuối của log |

## Câu hỏi ôn tập về Spring Boot, JPA và bảo mật

::::deep[Vì sao không trả thẳng entity ra ngoài?]
Entity có cả những trường người gọi không nên thấy, như hash của mật khẩu. Dùng DTO thì bạn chọn được trường nào trả về, và khi đổi bảng, API không bị đổi theo.
::::

::::deep[N+1 là gì, bạn nhận ra nó bằng cách nào?]
Một câu SQL lấy danh sách, rồi mỗi dòng có thể thêm một câu để lấy dữ liệu liên quan. Bật log SQL và đếm số câu cho một request. Cách sửa là lấy luôn dữ liệu đó trong câu đầu, ví dụ bằng `@EntityGraph`.
::::

::::deep[Đặt `@Transactional` rồi mà lỗi giữa chừng dữ liệu vẫn bị ghi một nửa. Bạn nghi những gì?]
Hàm được gọi từ hàm khác trong cùng class nên không đi qua proxy (object Spring bọc ngoài để mở transaction). Hoặc lỗi là checked exception, mặc định Spring không rollback. Hoặc code đã `catch` lỗi rồi bỏ qua.
::::

::::deep[Minh đăng nhập đúng, rồi gọi `GET /api/expenses/1` của Lan. Chặn ở đâu, trả mã nào?]
Chặn ở câu truy vấn: tìm theo cả id lẫn người chủ. Không thấy thì trả 404, để Minh không biết khoản đó có tồn tại.
::::

::::deep[Muốn thêm một cột cho bảng đang chạy, bạn sửa `V1` hay viết file mới?]
Viết file mới với số kế tiếp. `V1` đã chạy ở máy khác rồi. Sửa nó thì Flyway báo sai checksum (nội dung khác lần đã chạy) và app không khởi động.
::::

::::deep[Vì sao lưu hash của mật khẩu bằng BCrypt mà không dùng một hàm băm nhanh?]
Khi hash bị lộ, kẻ tấn công sẽ đoán thử hàng loạt mật khẩu. BCrypt cố ý chậm nên mỗi lần đoán đều tốn thời gian. Mỗi mật khẩu còn có một đoạn ngẫu nhiên riêng (salt), nên phải dò từng người một.
::::

## Vẽ lại đường đi của request trước khi sang chặng sau

Lấy một tờ giấy, vẽ đường đi của `POST /api/expenses` từ điện thoại tới bảng `expense` rồi quay về, và ghi mỗi mã lỗi cạnh bước trả về nó. Vẽ được mà không phải mở bài nào ra thì đi tiếp.

Hiện API mới chạy trên máy của bạn. Chặng sau đưa nó lên server, kèm test tự động để sửa code xong bạn không phải thử lại bằng tay.
