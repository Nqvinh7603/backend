---
title: DTO và kiểm tra dữ liệu vào
goal: Quyết định client được gửi gì, và chặn dữ liệu sai trước khi nó tới service.
minutes: 30
---

Khoản chi số 1 đang là phở bò, 45.000 đồng. Hãy gửi một request thêm mới, nhưng ghi thêm trường `id`:

```http file="requests.http"
### Thêm mà lại thành sửa
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-20", "note": "Overwritten", "amount": 1}
```

Server trả `200`, và khoản phở bò bị ghi đè, vì `save` gặp object có sẵn `id` thì sửa dòng có `id` đó.

## DTO tách dữ liệu request và response khỏi entity

**DTO (data transfer object) là class chỉ chứa những trường client được gửi hoặc được thấy. Không có trường `id` thì client không chọn được `id`.**

API không nhận thẳng entity `Expense` (class ứng với một bảng trong database) nữa. DTO cũng là nơi ghi luật kiểm tra dữ liệu (validation). Thêm thư viện vào `pom.xml` rồi bấm Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
```

Tạo hai record cạnh `Expense`, một cho request, một cho response. Với `import`, chọn tên bắt đầu bằng `jakarta.validation`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRequest.java"
package com.example.expenses.expense;

// ...

/** amount is a Long, not a long: only an object can be null, and null is how @NotNull sees a missing field. */
public record ExpenseRequest(
        @NotNull LocalDate spentOn,
        @NotBlank @Size(max = 200) String note,
        @NotNull @Positive Long amount) {
}
```

```java file="src/main/java/com/example/expenses/expense/ExpenseResponse.java"
package com.example.expenses.expense;

// ...

public record ExpenseResponse(Long id, LocalDate spentOn, String note, long amount) {

    public static ExpenseResponse from(Expense expense) {
        return new ExpenseResponse(expense.getId(), expense.getSpentOn(), expense.getNote(), expense.getAmount());
    }
}
```

| Luật | Đòi hỏi |
| --- | --- |
| `@NotNull` | Trường phải có giá trị |
| `@NotBlank` | Ít nhất một ký tự khác khoảng trắng |
| `@Size(max = 200)` | Khớp với `varchar(200)` trong bảng |
| `@Positive` | Số lớn hơn 0 |

`@Size` và `@Positive` bỏ qua `null`, nên `amount` cần thêm `@NotNull`.

Sửa controller, hàm `delete` giữ nguyên:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
    @GetMapping
    public List<ExpenseResponse> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenseService.list(minAmount);
    }

    @GetMapping("/{id}")
    public ExpenseResponse get(@PathVariable Long id) {
        return expenseService.get(id);
    }

    @PostMapping
    public ExpenseResponse create(@Valid @RequestBody ExpenseRequest request) {
        return expenseService.create(request);
    }
```

`ExpenseService` đổi qua lại giữa DTO và entity:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    public List<ExpenseResponse> list(long minAmount) {
        return expenses.findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(minAmount).stream()
                .map(ExpenseResponse::from)
                .toList();
    }

    public ExpenseResponse get(Long id) {
        return expenses.findById(id).map(ExpenseResponse::from).orElse(null);
    }

    public ExpenseResponse create(ExpenseRequest request) {
        if (request.spentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        Expense expense = new Expense(request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }
```

`new Expense(…)` luôn tạo object chưa có `id`, nên `save` ở đây luôn là thêm mới. Người gọi có gửi `id` thì Jackson, thư viện đổi JSON thành object, cũng bỏ qua.

## @Valid trả 400 trước khi controller chạy

**Có `@Valid`, dữ liệu sai luật bị trả 400 và hàm `create` không chạy. Quên `@Valid` thì các luật không được kiểm tra.**

```mermaid
flowchart LR
    A["JSON"] --> B["Jackson tạo ExpenseRequest"]
    B --> C{"Đúng luật?"}
    C -->|"không"| D["400, hàm create không chạy"]
    C -->|"có"| E["Controller, Service"]
    E --> F["Expense và database"]
```

Spring nhờ thư viện Hibernate Validator kiểm tra object. Thư viện này cùng dự án với Hibernate nhưng không làm việc với database.

Annotation chỉ là thông tin để code khác đọc. Bộ kiểm tra nhỏ này đọc chúng bằng reflection, cách để code xem cấu trúc của một class lúc chạy:

```java run
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.reflect.RecordComponent;

@Retention(RetentionPolicy.RUNTIME)
@interface Required {
}

record Form(@Required String note, @Required Long amount, String place) {
}

public class Main {
    static void check(Object form) throws Exception {
        for (RecordComponent part : form.getClass().getRecordComponents()) {
            Object value = part.getAccessor().invoke(form);
            if (part.isAnnotationPresent(Required.class) && value == null) {
                System.out.println(part.getName() + ": thiếu");
            }
        }
    }

    public static void main(String[] args) throws Exception {
        Form form = new Form("Pho bo", null, null);
        System.out.println("Đã tạo: " + form);
        check(form);
    }
}
```

```output
Đã tạo: Form[note=Pho bo, amount=null, place=null]
amount: thiếu
```

- `@interface` tạo một annotation mới, `RUNTIME` giữ nó lại tới lúc chạy.
- `getRecordComponents()` liệt kê các trường, `getAccessor().invoke(form)` lấy giá trị của một trường.

Object sai vẫn được tạo, tới lúc gọi `check` lỗi mới được phát hiện. `@Valid` có vai trò như lời gọi đó. Quên nó thì không có cảnh báo nào, server nhận cả ghi chú chỉ gồm một dấu cách (`id` của bạn có thể khác):

```json
{"id":2,"spentOn":"2026-12-20","note":" ","amount":5}
```

Vì vậy viết luật xong, hãy gửi thử một request sai để chắc server trả 400.

## Kiểm tra dữ liệu ở API và CHECK ở database đều cần

**Giữ cả hai: API báo lỗi sớm với đúng mã, còn `check` ở database chặn được cả câu SQL gõ tay.**

| Kiểm tra ở | Khi số tiền âm, người gọi nhận |
| --- | --- |
| API | 400, đúng là họ gửi sai |
| Chỉ `check (amount > 0)` trong bảng | 500, như thể server hỏng |

Dữ liệu trả về cũng cần DTO. Sau này bảng người dùng có cột mật khẩu đã băm (biến thành chuỗi không đọc ngược được), trả thẳng entity là lộ cột đó. Đổi lại, mỗi lần thêm trường bạn phải sửa thêm một hai chỗ.

## Tự làm

1. Chạy lại app, gửi hai request:

```http file="requests.http"
### Cố tình gửi id
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-22", "note": "Bun cha", "amount": 50000}

### Hai trường sai
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": " ", "amount": -5}
```

2. Xem lại khoản số 1:

```bash
curl http://localhost:8080/api/expenses/1
```

Bạn đã làm đúng khi request đầu trả về một `id` **mới**:

```json
{"id":3,"spentOn":"2026-12-22","note":"Bun cha","amount":50000}
```

Request thứ hai trả 400, và khoản số 1 không bị ghi đè. Câu trả lời 400 chưa nói trường nào sai. Bài sau sửa chỗ đó.

## Tự kiểm tra

::::deep[Vì sao `amount` trong `ExpenseRequest` là `Long` mà không phải `long`?]
`long` không bao giờ là `null`, nên `@NotNull` không bao giờ phát hiện được trường bị thiếu. Với `Long`, thiếu trường trong JSON thì giá trị là `null` và luật báo đúng tên trường.
::::

::::deep[Vì sao luật "không được ở tương lai" vẫn nằm trong service?]
Luật này cần biết hôm nay là ngày nào theo giờ Việt Nam, và service đang giữ `Clock` cho việc đó. Annotation hợp với những luật chỉ cần xét chính giá trị của trường.
::::

::::deep[Trang web đã kiểm tra form trước khi gửi. Server có cần kiểm tra nữa không?]
Có. Bất kỳ ai cũng gửi được request thẳng tới API mà không qua trang web, như bạn vừa làm. Kiểm tra ở trang web chỉ để người dùng tiện hơn.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao không dùng thẳng entity làm request và response?]{level=junior}
**Vì entity mô tả bảng, còn DTO mô tả những gì client được gửi và được thấy. Hai thứ đó thay đổi vì lý do khác nhau.**

Nhận thẳng entity thì client gửi được cả trường không dành cho họ, như `id` hay chủ sở hữu. Trả thẳng entity thì dễ lộ cột nhạy cảm, và đổi tên cột là làm hỏng client. Nhược điểm của DTO là phải viết thêm vài dòng chuyển đổi.
:::
