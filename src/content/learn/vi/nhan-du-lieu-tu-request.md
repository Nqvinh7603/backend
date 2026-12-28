---
title: Nhận dữ liệu từ request
goal: Viết API ghi, xem, xoá khoản chi, và gửi request tới nó từ IntelliJ.
minutes: 35
---

`/hello` lúc nào cũng trả về cùng một câu. API Sổ chi tiêu thì phải trả lời theo yêu cầu của client (phía gửi request): xem khoản chi số 1, chỉ lấy các khoản từ 20.000 đồng, hay ghi thêm một tô phở.

Dữ liệu của ba yêu cầu đó nằm ở ba chỗ khác nhau trong request. Số 1 nằm ngay trong đường dẫn, `/api/expenses/1`. Mức 20.000 nằm ở query, `?minAmount=20000`. Còn cả khoản chi thì nằm trong body, viết bằng JSON. Spring có một annotation (nhãn bắt đầu bằng `@`) cho mỗi chỗ, viết trước tham số của hàm.

## Viết API với @PathVariable, @RequestParam, @RequestBody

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

`@RequestMapping("/api/expenses")` là phần đầu chung của đường dẫn, phần ghi ở từng hàm được nối vào sau nó. `{id}` khớp với bất kỳ chữ gì ở vị trí đó, và tên trong ngoặc phải trùng với tên tham số `id`. Khi request không gửi `minAmount`, `defaultValue` cho nó giá trị 0. Nếu bỏ `defaultValue`, request thiếu `minAmount` sẽ nhận lỗi 400.

Tạm thời dữ liệu nằm trong một `Map`. Không dùng `HashMap` được, vì Tomcat, web server nằm trong ứng dụng Spring Boot, xử lý nhiều request cùng lúc, mỗi request trên một luồng (thread), tức là một dòng công việc chạy song song với các dòng khác. Hai luồng cùng ghi vào `HashMap` có thể làm mất dữ liệu. `ConcurrentHashMap` và `AtomicLong` là `Map` và bộ đếm dùng an toàn khi nhiều luồng cùng ghi. `incrementAndGet()` cộng 1 rồi trả ra số mới.

## Gửi request POST bằng file .http hoặc curl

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

Đây là dạng HTTP bạn đã học, `###` ngăn cách các request. Chạy ứng dụng, bấm tam giác xanh cạnh request đầu tiên:

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

Nút chạy file `.http` này thuộc gói Ultimate (trả phí) của IntelliJ. Hết hạn dùng thử thì mở file đó bằng [VS Code](https://code.visualstudio.com), cài tiện ích **REST Client** (miễn phí), rồi bấm **Send Request**.

Nếu quen dòng lệnh, bạn dùng `curl` (Windows: `curl.exe`). Lưu JSON vào file `expense.json` ở thư mục gốc, vì gõ thẳng trong PowerShell hay bị lỗi dấu ngoặc kép:

```bash
curl -i http://localhost:8080/api/expenses -H "Content-Type: application/json" -d "@expense.json"
```

## Hiểu cách Jackson đổi JSON thành object, lỗi 400 và 415

Bạn gửi JSON, tức là chữ, còn hàm `create` nhận được một object `Expense`. Spring đã đổi giúp ở giữa:

```mermaid
flowchart LR
    A["Tomcat"] --> B["DispatcherServlet"]
    B -->|"tra method và đường dẫn"| C["Đổi dữ liệu"]
    C -->|"Expense"| D["create()"]
    D -->|"Expense"| E["Jackson viết JSON"]
    C -->|"không đổi được"| F["400"]
```

DispatcherServlet là phần của Spring nhận mọi request và tìm hàm khớp cả method lẫn đường dẫn. Đúng đường dẫn mà sai method thì nó trả 405. Sau đó Spring thấy `@RequestBody` trên tham số nên đưa body cho Jackson, thư viện đọc và viết JSON. Jackson lấy giá trị theo tên trường, đổi `"2026-12-20"` thành `LocalDate` rồi gọi constructor của `Expense`. Hàm của bạn trả về object nào thì Jackson lại viết object đó thành JSON.

Việc đổi này diễn ra trước khi hàm của bạn chạy, nên đổi không được thì hàm không được gọi. Có hai lỗi hay gặp ở bước này.

Nếu quên `Content-Type`, Spring không biết body viết theo định dạng nào và trả 415. Trong `requests.http`, dòng đó nằm ngay dưới dòng `POST`, rồi một dòng trống, rồi mới tới JSON.

Nếu gửi thiếu `amount`, bạn nhận 400, và response không nói vì sao. Lý do nằm trong log của ứng dụng:

```text
JSON parse error: Cannot map `null` into type `long`
```

`long` không chứa được `null` nên bị từ chối. Nhưng request thiếu `spentOn` vẫn được nhận, vì biến kiểu `LocalDate` chứa được `null`. Bài DTO và kiểm tra dữ liệu vào sẽ dạy cách chặn.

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
