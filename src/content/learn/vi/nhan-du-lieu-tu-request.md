---
title: Nhận dữ liệu từ request
goal: Viết API ghi, xem, xoá khoản chi, và gửi request tới nó từ IntelliJ.
minutes: 35
---

`/hello` lúc nào cũng trả một câu. API Sổ chi tiêu thì phải nghe người gọi nói: cho xem khoản số 1, chỉ lấy khoản từ 20.000 đồng, ghi giúp một tô phở.

Ba lời nhờ đó nằm ở ba chỗ khác nhau trong request. Số 1 nằm ngay trong đường dẫn, `/api/expenses/1`. Mức 20.000 nằm ở query, `?minAmount=20000`. Còn cả khoản chi thì nằm trong body, viết bằng JSON. Spring có một nhãn cho mỗi chỗ, và bạn dán nhãn lên tham số của hàm.

## Bốn hàm cho bốn việc

Làm tiếp trên project `expenses`. Xoá `HelloController`, rồi tạo package `com.example.expenses.expense` với hai class. Class đầu là `Expense.java`:

```java
package com.example.expenses.expense;

import java.time.LocalDate;

public record Expense(Long id, LocalDate spentOn, String note, long amount) {
}
```

`Long` là dạng object của `long`, nên có thể là `null`: khoản mới gửi lên chưa có id.

Class sau là `ExpenseController.java`. IntelliJ tự thêm các dòng `import`, thiếu dòng nào thì bấm `Alt + Enter` (macOS: `Option + Enter`):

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

`@RequestMapping("/api/expenses")` là phần đầu chung, nhãn trên từng hàm nối vào sau nó. `{id}` khớp với bất kỳ chữ gì ở vị trí đó, và tên trong ngoặc phải trùng tên tham số `id`. Request không gửi `minAmount` thì `defaultValue` cho nó bằng 0, bỏ phần này đi thì thiếu `minAmount` là 400.

Tạm thời dữ liệu nằm trong một cái `Map`. Không dùng `HashMap` được, vì Tomcat xử lý nhiều request cùng lúc, mỗi request trên một luồng (thread), tức là một dòng công việc chạy song song với các dòng khác. Hai luồng cùng ghi vào `HashMap` có thể làm mất dữ liệu. `ConcurrentHashMap` và `AtomicLong` là `Map` và bộ đếm chịu được chuyện đó. `incrementAndGet()` cộng 1 rồi trả ra số mới.

## Gửi POST từ đâu

Thanh địa chỉ của trình duyệt chỉ gửi được `GET`. Tạo file `requests.http` ở thư mục gốc, ngang hàng `pom.xml`:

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

Đây là mẫu HTTP bạn đã học, `###` ngăn các request. Chạy ứng dụng, bấm tam giác xanh cạnh request đầu tiên:

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

Tam giác này thuộc bản Ultimate của IntelliJ. Hết hạn dùng thử thì mở cùng file đó bằng [VS Code](https://code.visualstudio.com), cài tiện ích **REST Client** (miễn phí), rồi bấm **Send Request**.

Ai quen dòng lệnh thì dùng `curl` (Windows: `curl.exe`). Để JSON trong file `expense.json` ở thư mục gốc, vì PowerShell xử lý dấu ngoặc kép theo kiểu riêng:

```bash
curl -i http://localhost:8080/api/expenses -H "Content-Type: application/json" -d "@expense.json"
```

## JSON thành Expense ở đoạn nào

Bạn gửi chữ, còn hàm `create` nhận được hẳn một object. Ở giữa có người đổi giúp:

```mermaid
flowchart LR
    A["Tomcat"] --> B["DispatcherServlet"]
    B -->|"tra method và đường dẫn"| C["Đổi dữ liệu"]
    C -->|"Expense"| D["create()"]
    D -->|"Expense"| E["Jackson viết JSON"]
    C -->|"không đổi được"| F["400"]
```

DispatcherServlet tìm hàm khớp cả method lẫn đường dẫn. Đúng đường dẫn mà sai method thì nó trả 405. Tìm được rồi, nó thấy `@RequestBody` trên tham số nên đưa body cho Jackson. Jackson lấy giá trị theo tên trường, đổi `"2026-12-20"` thành `LocalDate` rồi gọi constructor của `Expense`. Hàm của bạn trả về object nào thì Jackson lại viết object đó thành JSON.

Việc đổi này diễn ra trước khi hàm của bạn chạy, nên hỏng ở đây thì hàm không được gọi. Có hai cách hỏng bạn sẽ gặp sớm.

Quên `Content-Type` thì Spring không biết body viết bằng gì, và trả 415. Trong `requests.http`, dòng đó nằm ngay dưới dòng `POST`, rồi một dòng trống, rồi mới tới JSON.

Gửi thiếu `amount` thì nhận 400, và response không nói vì sao. Lý do nằm trong log của ứng dụng:

```text
JSON parse error: Cannot map `null` into type `long`
```

`long` không chứa được `null` nên bị từ chối. Thiếu `spentOn` thì lại lọt, vì `LocalDate` nhận `null`. Bài DTO và validation sẽ bịt chỗ này.

## Tự làm

1. Chạy lại ứng dụng. `POST` phở bò, rồi một khoản `{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}`. Khoản sau có `"id":2`.
2. `GET` với `?minAmount=20000`: chỉ còn phở bò. Với `?minAmount=abc`: 400.
3. `DELETE` khoản 2, rồi `GET /api/expenses`: còn một khoản.
4. `GET /api/expenses/99`: 200 với body trống. Đáng lẽ phải là 404, và `POST` đáng lẽ là 201. Bài Trả lời đúng chuẩn sẽ sửa.
5. Chạy lại ứng dụng rồi `GET /api/expenses`: ra `[]`. Dữ liệu chỉ ở trong RAM.

Rồi làm bài có máy chấm: tự khớp `/api/expenses/{id}` với một đường dẫn.

## Tự kiểm tra

::::deep[Gọi `/api/expenses/abc` thì hàm `get` có chạy không?]
Không. Spring phải đổi `"abc"` thành `Long` trước khi gọi hàm. Đổi không được nên nó trả 400.
::::

::::deep[Client gửi `{"id": 77, …}` khi thêm khoản mới. Khoản đó mang id nào?]
Id do server đếm. Hàm `create` không dùng `request.id()`.
::::

::::deep[Vì sao điều kiện lọc nằm ở query, không nằm ở đường dẫn?]
Bộ lọc chỉ thu hẹp danh sách, bỏ đi thì request vẫn có nghĩa. Thêm điều kiện thứ hai cũng chỉ cần nối `&`.
::::

## Khi phỏng vấn hỏi

:::interview[@PathVariable và @RequestParam khác nhau thế nào?]{level=junior}
**`@PathVariable` lấy một đoạn của đường dẫn để chỉ đúng một thứ. `@RequestParam` lấy giá trị ở query, thường để lọc hay phân trang.**

`/api/expenses/1` thiếu số 1 thì thành một request khác. `?minAmount=20000` thiếu đi thì vẫn là danh sách đó, và ta đặt được giá trị mặc định. Cả hai đều được đổi kiểu trước, sai kiểu thì ra 400.
:::
