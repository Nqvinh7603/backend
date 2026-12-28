---
title: "Sổ ôn: Web và Spring Boot"
goal: Kể lại được đường đi của một request, và tìm ra chỗ còn hổng.
minutes: 15
kind: sheet
---

Chặng này có nhiều tên gọi, nhưng tên nào cũng đứng ở một chỗ trên cùng một con đường: request đi vào, qua vài trạm, tới database rồi quay ra. Quên một cái tên thì tìm lại chỗ nó đứng.

## Một request đi qua đâu

Người dùng bấm lưu một khoản chi. Che cột phải, tự kể từng trạm.

| Trạm | Làm gì |
| --- | --- |
| [Tomcat](https://steelreed.com/learn/web-chay-the-nao/) | Đọc byte từ mạng thành một request HTTP. |
| [Spring Security](https://steelreed.com/learn/dang-nhap-bang-jwt/) | Kiểm tra chữ ký và hạn của token. Không đạt thì trả 401, dừng ở đây. |
| [DispatcherServlet](https://steelreed.com/learn/spring-boot-dau-tien/) | Tra method và đường dẫn để biết gọi hàm nào. |
| [Đọc dữ liệu vào](https://steelreed.com/learn/nhan-du-lieu-tu-request/) | Lấy id từ đường dẫn, đổi JSON trong body thành một DTO. |
| [Validation](https://steelreed.com/learn/dto-va-validation/) | Kiểm tra DTO. Sai thì trả 400, hàm của bạn không được gọi. |
| [Controller](https://steelreed.com/learn/ba-lop/) | Nhận request, gọi service, trả kết quả. Không chứa luật. |
| [Service](https://steelreed.com/learn/ba-lop/) | Giữ luật của ứng dụng: ngày không ở tương lai, khoản chi phải là của người gọi. |
| [Transaction](https://steelreed.com/learn/transactional/) | Mở trước khi hàm có `@Transactional` chạy, chốt khi hàm chạy xong. |
| [Repository](https://steelreed.com/learn/jpa-entity-va-repository/) | Đổi lời gọi hàm thành SQL, đổi các dòng thành object. |
| [Xử lý lỗi](https://steelreed.com/learn/tra-loi-dung-chuan/) | Exception nào ra mã nào, viết ở một chỗ. |

## Ai đọc các nhãn này

Với mỗi chữ có `@`, tự nói ai đọc nó, và đọc xong thì làm gì. Rồi mới xem lời giải bên dưới.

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
- Constructor nhận `ExpenseService`: Spring đưa vào, tức là [dependency injection](https://steelreed.com/learn/dependency-injection/).
- `@PutMapping`, `@PathVariable`, `@RequestBody`: đường dẫn nào tới hàm này, và lấy dữ liệu ở phần nào của request.
- `@Valid`: kiểm tra `request` trước. Quên nó thì mọi luật ghi trên DTO không có tác dụng.

## Thấy mã này thì tìm ở đâu

| Thấy | Nguyên nhân hay gặp | Bắt đầu tìm ở |
| --- | --- | --- |
| Không nối được | App chưa chạy, hoặc sai cổng | Cửa sổ đang chạy app |
| 400 | Body sai kiểu, hoặc không qua validation | Tên trường trong câu trả lời |
| 401 | Thiếu token, token hết hạn hoặc sai chữ ký | Header `WWW-Authenticate` |
| 404 | Sai đường dẫn, hoặc khoản chi không phải của bạn | Đường dẫn và id |
| 405 | Đúng đường dẫn, sai method | Chữ đầu tiên của request |
| 409 | Đụng dữ liệu đang có, như trùng tên nhóm | `detail` trong câu trả lời |
| 415 | Quên `Content-Type: application/json` | Header của request |
| 500 | Lỗi trong code hay database | Log của app, dòng đầu tiên có tên class của bạn |
| App không khởi động | Thiếu cấu hình, migration bị sửa, bảng lệch với entity | Câu cuối của log |

## Tự hỏi mình

::::deep[Vì sao không trả thẳng entity ra ngoài?]
Entity có cả những trường người gọi không nên thấy, như hash của mật khẩu. DTO để bạn chọn trường nào ra ngoài, và đổi bảng thì API không đổi theo.
::::

::::deep[N+1 là gì, bạn nhận ra nó bằng cách nào?]
Một câu lấy danh sách, rồi mỗi dòng có thể thêm một câu để lấy phần đi kèm. Bật log SQL và đếm số câu cho một request. Chữa bằng cách lấy luôn phần đi kèm trong câu đầu.
::::

::::deep[Đặt `@Transactional` rồi mà lỗi giữa chừng dữ liệu vẫn bị ghi một nửa. Bạn nghi những gì?]
Hàm được gọi từ hàm khác trong cùng class nên không đi qua proxy. Hoặc lỗi là checked exception. Hoặc ai đó đã `catch` rồi bỏ qua.
::::

::::deep[Minh đăng nhập đúng, rồi gọi `GET /api/expenses/1` của Lan. Chặn ở đâu, trả mã nào?]
Chặn ở câu truy vấn: tìm theo cả id lẫn người chủ. Không thấy thì trả 404, để Minh không biết khoản đó có tồn tại.
::::

::::deep[Muốn thêm một cột cho bảng đang chạy, bạn sửa `V1` hay viết file mới?]
Viết file mới với số kế tiếp. `V1` đã chạy ở máy khác rồi, sửa nó thì Flyway báo sai checksum và app không khởi động.
::::

::::deep[Vì sao lưu hash của mật khẩu bằng BCrypt mà không dùng một hàm băm nhanh?]
Hash bị lộ thì kẻ xấu sẽ đoán thử hàng loạt. BCrypt cố ý chậm nên mỗi lần đoán đều tốn thời gian, và mỗi người có một đoạn ngẫu nhiên riêng nên không dò chung được.
::::

## Đi tiếp khi nào

Lấy một tờ giấy, vẽ đường đi của `POST /api/expenses` từ điện thoại tới bảng `expense` rồi quay về, và ghi mỗi mã lỗi cạnh trạm sinh ra nó. Vẽ được mà không phải mở bài nào ra thì đi tiếp.

API của bạn mới chạy trên máy mình. Chặng sau đưa nó lên mạng, kèm test để mỗi lần sửa bạn khỏi phải thử lại bằng tay.
