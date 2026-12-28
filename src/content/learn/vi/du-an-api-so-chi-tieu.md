---
title: "Dự án: API Sổ chi tiêu"
goal: Thêm báo cáo tháng, chạy thử cả API từ database trống, và biết chắc nó đúng.
minutes: 120
kind: project
---

Cuối tháng Lan mở Sổ chi tiêu và muốn biết tháng này đã chi bao nhiêu cho từng nhóm. API của bạn có đủ dữ liệu, nhưng chưa có đường dẫn nào trả về báo cáo đó. Đây là chức năng cuối cùng của API sau mười tám bài vừa rồi. Viết xong, bạn chạy thử cả API như một người dùng thật, kể cả những request cố tình gửi sai.

## Kết quả cần đạt: API báo cáo tháng và 22 request kiểm tra

Gọi `GET /api/reports/monthly?month=2026-12` và API trả lời:

```json
{"month":"2026-12","total":94000,"categories":[{"categoryId":1,"name":"Food","total":60000},{"categoryId":2,"name":"Coffee","total":29000},{"categoryId":null,"name":null,"total":5000}]}
```

Đi kèm là file `requests.http` có 22 request. Chạy hết và so kết quả thì biết API còn đúng hay không.

Trước khi viết, hãy tự giải thích một request đi qua các phần dưới đây ra sao. Phần nào chưa rõ thì mở lại bài:

| Phần | Việc | Bài |
| --- | --- | --- |
| Filter | Kiểm tra token | [Đăng nhập bằng JWT](https://steelreed.com/learn/dang-nhap-bang-jwt/) |
| Controller | Đổi JSON thành DTO, kiểm tra | [DTO và kiểm tra dữ liệu vào](https://steelreed.com/learn/dto-va-validation/) |
| Service | Kiểm tra luật nghiệp vụ, mở transaction | [Ba lớp của một ứng dụng](https://steelreed.com/learn/ba-lop/), [@Transactional](https://steelreed.com/learn/transactional/) |
| Repository | Gửi SQL, luôn lọc theo chủ của dữ liệu | [Dữ liệu của ai người nấy xem](https://steelreed.com/learn/du-lieu-cua-ai-nguoi-nay-xem/) |
| Lỗi | Đổi exception thành 4xx | [Trả lời đúng chuẩn](https://steelreed.com/learn/tra-loi-dung-chuan/) |

Dự án có bốn bước: viết báo cáo, tạo lại database trống, chạy file request rồi so kết quả, đưa lên GitHub.

## Bước 1: viết API báo cáo chi tiêu theo tháng

Tạo package `report`. Hai record dưới đây mô tả JSON mà API trả về:

```java file="src/main/java/com/example/expenses/report/CategoryTotal.java"
package com.example.expenses.report;

// ...

/** categoryId and name are null for the expenses that are not in any category. */
public record CategoryTotal(Long categoryId, String name, long total) {
}
```

```java file="src/main/java/com/example/expenses/report/MonthlyReport.java"
package com.example.expenses.report;

// ...

public record MonthlyReport(YearMonth month, long total, List<CategoryTotal> categories) {
}
```

Database làm phần cộng tiền, nên app không phải đọc mọi khoản chi về Java:

```java file="src/main/java/com/example/expenses/report/ReportRepository.java"
package com.example.expenses.report;

// ...

public interface ReportRepository extends Repository<Expense, Long> {

    @Query("""
            select new com.example.expenses.report.CategoryTotal(c.id, c.name, sum(e.amount))
            from Expense e left join e.category c
            where e.owner.id = :ownerId and e.spentOn >= :from and e.spentOn < :to
            group by c.id, c.name
            order by sum(e.amount) desc
            """)
    List<CategoryTotal> totalPerCategory(Long ownerId, LocalDate from, LocalDate to);
}
```

Câu này viết bằng JPQL, giống SQL nhưng dùng tên class và tên trường. `new …CategoryTotal(…)` biến mỗi dòng kết quả thành một record, và phải ghi đủ tên package. Chữ `left` trước `join` giữ lại các khoản chưa có nhóm. Dùng `join` thường thì khoản gửi xe 5.000 đồng bị thiếu trong báo cáo mà không có lỗi nào.

Interface này kế thừa `Repository`, kiểu cha không có sẵn hàm nào, vì báo cáo chỉ đọc nên không cần `save` hay `delete`. Khi import, chọn `org.springframework.data.repository.Repository`, đừng nhầm với annotation trùng tên.

SQL thật mà Hibernate gửi đi gần như câu bạn viết ở chặng 3:

```text
select c1_0.id,c1_0.name,sum(e1_0.amount) from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.owner_id=? and e1_0.spent_on>=? and e1_0.spent_on<? group by c1_0.id,c1_0.name order by sum(e1_0.amount) desc
```

Service đổi tháng thành khoảng ngày và cộng tổng. Tháng không có khoản nào thì `sum()` của stream trả 0:

```java file="src/main/java/com/example/expenses/report/ReportService.java"
package com.example.expenses.report;

// ...

@Service
public class ReportService {

    private final ReportRepository reports;

    public ReportService(ReportRepository reports) {
        this.reports = reports;
    }

    public MonthlyReport monthly(Long ownerId, YearMonth month) {
        List<CategoryTotal> categories =
                reports.totalPerCategory(ownerId, month.atDay(1), month.plusMonths(1).atDay(1));
        long total = categories.stream().mapToLong(CategoryTotal::total).sum();
        return new MonthlyReport(month, total, categories);
    }
}
```

```java file="src/main/java/com/example/expenses/report/ReportController.java"
package com.example.expenses.report;

// ...

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping("/monthly")
    public MonthlyReport monthly(@AuthenticationPrincipal Jwt jwt, @RequestParam YearMonth month) {
        return reportService.monthly(CurrentUser.idOf(jwt), month);
    }
}
```

`month` không có `required = false`, nên request thiếu tham số này nhận mã 400.

## Bước 2: tạo lại database trống

Lệnh đầu dưới đây xoá hết dữ liệu trong database trên máy bạn. Nhờ vậy id bắt đầu lại từ 1 và khớp với bảng ở bước 3. Không dùng Docker thì chạy `drop table expense, category, app_user, flyway_schema_history;` trong `psql`:

```bash
docker compose down -v
docker compose up -d --wait
```

Chạy app. Trong log, Flyway (công cụ chạy lần lượt các file SQL tạo bảng) phải chạy đủ bốn file, từ V1 tới V4.

## Bước 3: kiểm tra API bằng file requests.http

Thay nội dung `requests.http` bằng đoạn này. Sau request số 2 và số 20, dán token vào `@lan` và `@minh`:

```http file="requests.http"
@lan = dán-token-vào-đây
@minh = dán-token-vào-đây

### 1. Lan đăng ký
POST http://localhost:8080/api/auth/register
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}

### 2. Lan đăng nhập
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}

### 3. Không có token
GET http://localhost:8080/api/expenses

### 4. Nhóm Food
POST http://localhost:8080/api/categories
Authorization: Bearer {{lan}}
Content-Type: application/json

{"name": "Food"}

### 5. Nhóm Coffee
POST http://localhost:8080/api/categories
Authorization: Bearer {{lan}}
Content-Type: application/json

{"name": "Coffee"}

### 6. Một khoản trong Food
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}

### 7. Một khoản trong Coffee
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Iced milk coffee", "amount": 29000, "categoryId": 2}

### 8. Không có nhóm
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}

### 9. Tháng khác
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-11-30", "note": "Bun cha", "amount": 50000, "categoryId": 1}

### 10. Sửa một khoản
PUT http://localhost:8080/api/expenses/1
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo, large", "amount": 60000, "categoryId": 1}

### 11. Trang thứ hai
GET http://localhost:8080/api/expenses?page=1&size=2
Authorization: Bearer {{lan}}

### 12. Tháng 12, chỉ Food
GET http://localhost:8080/api/expenses?month=2026-12&categoryId=1
Authorization: Bearer {{lan}}

### 13. Báo cáo tháng 12
GET http://localhost:8080/api/reports/monthly?month=2026-12
Authorization: Bearer {{lan}}

### 14. Tháng không có khoản nào
GET http://localhost:8080/api/reports/monthly?month=2026-10
Authorization: Bearer {{lan}}

### 15. Hai trường sai
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-20", "note": " ", "amount": -5}

### 16. Gộp Coffee vào Food
POST http://localhost:8080/api/categories/2/merge-into/1
Authorization: Bearer {{lan}}

### 17. Xoá một khoản
DELETE http://localhost:8080/api/expenses/4
Authorization: Bearer {{lan}}

### 18. Nó đã mất
GET http://localhost:8080/api/expenses/4
Authorization: Bearer {{lan}}

### 19. Minh đăng ký
POST http://localhost:8080/api/auth/register
Content-Type: application/json

{"email": "minh@example.com", "password": "a password for minh"}

### 20. Minh đăng nhập
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "minh@example.com", "password": "a password for minh"}

### 21. Minh đọc khoản chi của Lan
GET http://localhost:8080/api/expenses/1
Authorization: Bearer {{minh}}

### 22. Báo cáo của Minh
GET http://localhost:8080/api/reports/monthly?month=2026-12
Authorization: Bearer {{minh}}
```

So từng kết quả:

| Request | Mã | Phải thấy |
| --- | --- | --- |
| 1, 19 | 201 | `id` và `email`, không có mật khẩu |
| 2, 20 | 200 | `token` |
| 3 | 401 | Không có body |
| 4 tới 9 | 201 | Số 8 có `"category":null` |
| 10 | 200 | `"amount":60000` |
| 11 | 200 | Hai khoản, `"totalItems":4`, `"totalPages":2` |
| 12 | 200 | Một khoản |
| 13 | 200 | `"total":94000`, ba dòng nhóm |
| 14 | 200 | `"total":0,"categories":[]` |
| 15 | 400 | Lỗi ở `amount` và `note` |
| 16 | 200 | `"movedExpenses":1` |
| 17 | 204 | Không có body |
| 18 | 404 | `Expense 4 not found` |
| 21 | 404 | `Expense 1 not found` |
| 22 | 200 | `"total":0`, vì Minh chưa chi gì |

Gặp kết quả sai đầu tiên thì dừng lại sửa, vì request sau dựa vào kết quả của request trước. Nếu nhận mã 500, đọc log của app và tìm dòng `Caused by` cuối cùng. Nếu nhận mã 401 ở request khác số 3, xem token đã quá một giờ chưa.

## Bước 4: đưa dự án lên GitHub

Xoá hai token khỏi `requests.http`. Tìm chữ `JWT_SECRET` trong dự án: chỉ được thấy `${JWT_SECRET}`, không được thấy khoá thật. `.idea` phải nằm trong `.gitignore`, vì IntelliJ có thể cất biến môi trường ở đó.

Project này chưa có repo trên GitHub, nên tạo nó trước, như ở bài [GitHub và pull request](https://steelreed.com/learn/github-va-pull-request/). Không muốn người khác xem thì thay `--public` bằng `--private`:

```bash
git status
git add .
git commit -m "Add the monthly report"
gh repo create expense-tracker --public --source=. --remote=origin
git push -u origin main
```

## Tự kiểm tra

Dự án đã xong khi:

- Cả 22 request cho đúng kết quả từ một database trống.
- Gửi lại số 13 sau khi gộp nhóm: Food là 89.000, tổng vẫn 94.000.
- Tắt app rồi bật lại, dữ liệu còn nguyên.
- Bạn giải thích được request số 6 đi qua những phần nào mà không nhìn code.

::::deep[Vì sao tổng tháng vẫn là 94.000 sau khi gộp nhóm?]
Gộp nhóm chỉ đổi cột `category_id`, không đổi số tiền. Tổng thay đổi nghĩa là việc gộp đã làm mất hoặc nhân đôi khoản chi.
::::

::::deep[Báo cáo không nhận `ownerId` từ đường dẫn. Nó biết tính cho ai bằng cách nào?]
Từ `sub` trong token, qua `CurrentUser.idOf(jwt)`. Nếu nhận từ đường dẫn thì Minh ghi số 1 là xem được báo cáo của Lan.
::::

::::deep[Vì sao không đọc hết khoản chi rồi cộng bằng stream như ở chặng 2?]
Kết quả giống nhau, nhưng mọi dòng phải đi qua mạng và nằm trong bộ nhớ của app. Khi database tự cộng, nó chỉ gửi về vài dòng kết quả.
::::

## Tính năng làm thêm cho API Sổ chi tiêu

- `GET /api/reports/yearly?year=2026`: mười hai tổng tháng.
- `DELETE /api/categories/{id}`: nhóm còn khoản chi thì trả 409.
- Tìm khoản chi theo chữ trong ghi chú, vẫn có phân trang.

Gửi tay 22 request sau mỗi lần sửa code rất mất công, nên sớm muộn bạn cũng bỏ qua. Ở chặng sau, bạn viết test tự động để máy làm việc này.
