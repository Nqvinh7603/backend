---
title: Nhận dữ liệu từ request
goal: Viết API ghi, xem, xoá khoản chi, và gửi request tới nó từ IntelliJ.
minutes: 35
---

`/hello` lúc nào cũng trả về cùng một câu. API Sổ chi tiêu thì phải trả lời theo yêu cầu của client (phía gửi request): xem khoản chi số 1, chỉ lấy các khoản từ 20.000 đồng, hay ghi thêm một tô phở.

## Viết API với @PathVariable, @RequestParam, @RequestBody

**Dữ liệu nằm ở ba chỗ trong request, và Spring có một annotation (nhãn bắt đầu bằng `@`) cho mỗi chỗ.**

| Chỗ | Ví dụ | Viết trước tham số |
| --- | --- | --- |
| Đường dẫn | `/api/expenses/1` | `@PathVariable` |
| Query | `?minAmount=20000` | `@RequestParam` |
| Body | Cả khoản chi, viết bằng JSON | `@RequestBody` |

Làm tiếp trên project `expenses`. Xoá `HelloController`, rồi tạo package `com.example.expenses.expense` với `Expense.java`. `Long` là dạng object của `long`, nên có thể là `null`: khoản mới gửi lên chưa có id.

```java
package com.example.expenses.expense;

import java.time.LocalDate;

public record Expense(Long id, LocalDate spentOn, String note, long amount) {
}
```

Class sau là `ExpenseController.java`. Thiếu dòng `import` nào thì bấm `Alt + Enter` (macOS: `Option + Enter`):

```java
package com.example.expenses.expense;

// ...

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    // Many requests run at the same moment, so a plain HashMap and a plain counter are not safe here.
    private final Map<Long, Expense> expenses = new ConcurrentHashMap<>();
    private final AtomicLong lastId = new AtomicLong();

    // GET /api/expenses?minAmount=20000
    @GetMapping
    public List<Expense> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenses.values().stream()
                .filter(expense -> expense.amount() >= minAmount)
                .toList();
    }

    // GET /api/expenses/1
    @GetMapping("/{id}")
    public Expense get(@PathVariable Long id) {
        return expenses.get(id);
    }

    // POST /api/expenses with the expense as JSON in the body
    @PostMapping
    public Expense create(@RequestBody Expense request) {
        Long id = lastId.incrementAndGet();
        Expense expense = new Expense(id, request.spentOn(), request.note(), request.amount());
        expenses.put(id, expense);
        return expense;
    }

    // DELETE /api/expenses/1
    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        expenses.remove(id);
    }
}
```

- `@RequestMapping` là phần đầu chung, phần ghi ở từng hàm được nối vào sau.
- `{id}` khớp với bất kỳ chữ gì, và phải trùng với tên tham số `id`.
- Request không gửi `minAmount` thì `defaultValue` cho nó giá trị 0. Bỏ `defaultValue` thì request đó nhận lỗi 400.

Tomcat, web server trong ứng dụng, xử lý nhiều request cùng lúc, mỗi request trên một luồng (thread), tức một dòng công việc chạy song song. Hai luồng cùng ghi vào `HashMap` có thể làm mất dữ liệu.

`ConcurrentHashMap` và bộ đếm `AtomicLong` an toàn khi nhiều luồng cùng ghi. `incrementAndGet()` cộng 1 rồi trả ra số mới.

## Gửi request POST bằng file .http hoặc curl

**Thanh địa chỉ của trình duyệt chỉ gửi được `GET`. Muốn gửi `POST` hay `DELETE` thì dùng file `.http` hoặc `curl`.**

Tạo file `requests.http` ở thư mục gốc, ngang hàng `pom.xml`, `###` ngăn cách các request:

```http
### Ghi một khoản chi
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### Xem mọi khoản từ 20.000 đồng
GET http://localhost:8080/api/expenses?minAmount=20000

### Xem khoản số 1
GET http://localhost:8080/api/expenses/1

### Xoá khoản số 1
DELETE http://localhost:8080/api/expenses/1
```

Chạy ứng dụng, bấm tam giác xanh cạnh request đầu tiên:

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

Nút này thuộc gói Ultimate (trả phí) của IntelliJ. Hết hạn dùng thử thì mở file bằng [VS Code](https://code.visualstudio.com), cài tiện ích **REST Client** (miễn phí), rồi bấm **Send Request**.

Với `curl` (Windows: `curl.exe`), lưu JSON vào file `expense.json` ở thư mục gốc, vì gõ thẳng trong PowerShell hay bị lỗi dấu ngoặc kép:

```bash
curl -i http://localhost:8080/api/expenses -H "Content-Type: application/json" -d "@expense.json"
```

## Hiểu cách Jackson đổi JSON thành object, lỗi 400 và 415

**Spring đổi JSON thành object trước khi gọi hàm của bạn. Đổi không được thì hàm không chạy.**

```mermaid
flowchart LR
    A["Tomcat"] --> B["DispatcherServlet"]
    B -->|"tra method và đường dẫn"| C["Đổi dữ liệu"]
    C -->|"Expense"| D["create()"]
    D -->|"Expense"| E["Jackson viết JSON"]
    C -->|"không đổi được"| F["400"]
```

1. DispatcherServlet, phần của Spring nhận mọi request, tìm hàm khớp cả method lẫn đường dẫn.
2. Thấy `@RequestBody`, Spring đưa body cho Jackson, thư viện đọc và viết JSON.
3. Jackson lấy giá trị theo tên trường rồi gọi constructor của `Expense`.
4. Object hàm trả về được Jackson viết lại thành JSON.

| Lỗi | Nguyên nhân |
| --- | --- |
| 405 | Đúng đường dẫn mà sai method |
| 415 | Quên `Content-Type`, Spring không biết body viết theo định dạng nào |
| 400 | Đổi không được, ví dụ thiếu `amount` |

Response 400 không nói vì sao, lý do nằm trong log của ứng dụng:

```text
JSON parse error: Cannot map `null` into type `long`
```

`long` không chứa được `null` nên bị từ chối. Request thiếu `spentOn` vẫn được nhận, vì `LocalDate` chứa được `null`. Bài DTO sẽ dạy cách chặn.

## Tự làm

1. Chạy lại ứng dụng. `POST` phở bò, rồi một khoản `{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}`. Khoản sau có `"id":2`.
2. `GET` với `?minAmount=20000`: chỉ còn phở bò. Với `?minAmount=abc`: 400.
3. `DELETE` khoản 2, rồi `GET /api/expenses`: còn một khoản.
4. `GET /api/expenses/99`: 200 với body trống. Đáng lẽ phải là 404, và `POST` đáng lẽ là 201. Bài Trả lời đúng chuẩn sẽ sửa.
5. Chạy lại ứng dụng rồi `GET /api/expenses`: ra `[]`. Dữ liệu chỉ ở trong RAM.

Sau đó làm bài có máy chấm: tự viết đoạn code so `/api/expenses/{id}` với một đường dẫn.

## Tự kiểm tra

::::deep[Gọi `/api/expenses/abc` thì hàm `get` có chạy không?]
Không. Spring phải đổi `"abc"` thành `Long` trước khi gọi hàm. Đổi không được nên nó trả 400.
::::

::::deep[Client gửi `{"id": 77, …}` khi thêm khoản mới. Khoản đó mang id nào?]
Id do server đếm. Hàm `create` không dùng `request.id()`.
::::

::::deep[Vì sao điều kiện lọc nằm ở query, không nằm ở đường dẫn?]
Bộ lọc chỉ thu hẹp danh sách, bỏ nó đi thì request vẫn có nghĩa. Muốn thêm điều kiện thứ hai, chỉ cần nối bằng `&`.
::::

## Khi phỏng vấn hỏi

:::interview[@PathVariable và @RequestParam khác nhau thế nào?]{level=junior}
**`@PathVariable` lấy một đoạn của đường dẫn để chỉ đúng một thứ. `@RequestParam` lấy giá trị ở query, thường để lọc hay phân trang.**

Bỏ số 1 khỏi `/api/expenses/1` thì thành một request khác. Bỏ `?minAmount=20000` thì vẫn là danh sách đó, và mình đặt được giá trị mặc định. Cả hai đều được đổi kiểu trước khi hàm chạy, sai kiểu thì trả về 400.
:::
