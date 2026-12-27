---
title: DTO và kiểm tra dữ liệu vào
goal: Quyết định client được gửi gì, và chặn dữ liệu sai trước khi nó tới service.
minutes: 30
---

Khoản chi số 1 đang là phở bò, 45.000 đồng. Hãy gửi một request **thêm mới**, nhưng nhét thêm `id` vào:

```http file="requests.http"
### Thêm mà lại thành sửa
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-20", "note": "Overwritten", "amount": 1}
```

Server trả `200`, và bát phở biến mất. Bài trước đã cho thấy lý do: `save` gặp object có sẵn `id` thì đi sửa dòng đó. Client không nên có quyền gửi `id`.

## Nói dễ hiểu

**DTO** (data transfer object) là class chỉ để chở dữ liệu vào hoặc ra khỏi API. Bạn viết một cái cho chiều vào, một cái cho chiều ra, tách khỏi entity.

Giống tờ phiếu ở quầy ngân hàng. Bạn chỉ điền được các ô có trên phiếu, còn cuốn sổ bên trong do nhân viên ghi. Phiếu không có ô "số dư" thì bạn không tự sửa được số dư.

**Validation** là kiểm tra tờ phiếu trước khi nhận: ô nào trống, số nào âm thì trả lại ngay.

## Viết thử

**Bước 1.** Thêm vào `pom.xml` rồi bấm Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
```

**Bước 2.** Tạo hai record cạnh `Expense`. Với `import`, chọn tên bắt đầu bằng `jakarta.validation`.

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

| Annotation | Đòi hỏi |
| --- | --- |
| `@NotNull` | Phải có giá trị |
| `@NotBlank` | Phải có ít nhất một ký tự khác khoảng trắng |
| `@Size(max = 200)` | Dài tối đa 200, khớp với `varchar(200)` trong bảng |
| `@Positive` | Lớn hơn 0 |

`@Size` và `@Positive` bỏ qua `null`, nên `amount` cần cả `@NotNull`.

**Bước 3.** Trong `ExpenseController`, đổi kiểu và thêm `@Valid`. Hàm `delete` giữ nguyên.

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

**Bước 4.** `ExpenseService` đổi qua lại giữa DTO và entity:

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

`new Expense(…)` luôn tạo object chưa có `id`, nên `save` ở đây luôn là thêm mới.

## Bên trong máy

```mermaid
flowchart LR
    A["JSON"] --> B["Jackson tạo ExpenseRequest"]
    B --> C{"Đúng luật?"}
    C -->|"không"| D["400, hàm create không chạy"]
    C -->|"có"| E["Controller, Service"]
    E --> F["Expense và database"]
```

1. Jackson đọc JSON, tạo `ExpenseRequest`. Record này không có trường `id`, nên `id` trong JSON bị bỏ qua.
2. Spring thấy `@Valid` ở tham số, liền đưa object cho thư viện **Hibernate Validator**. Nó cùng nhà với Hibernate nhưng không đụng tới database.
3. Có luật nào sai thì Spring ném lỗi và trả 400. Hàm `create` của bạn chưa hề được gọi.

Annotation tự nó không làm gì. Nó là cái nhãn, phải có ai đó đọc. Đây là một bộ kiểm tra tí hon:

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

`@interface` tạo ra một annotation mới, `RUNTIME` giữ nó lại tới lúc chạy. Object sai vẫn được tạo ra bình thường. Chỉ khi `check` đi qua từng trường và nhìn nhãn thì lỗi mới lộ. Quên gọi `check` thì mọi nhãn đều vô dụng.

### Bảng đã có `check (amount > 0)`, sao còn kiểm tra ở đây

Hai lớp lo hai việc. Lớp ở API báo sớm, để client biết mình gửi sai. Lớp ở database chặn mọi đường ghi, kể cả câu SQL gõ tay. Bỏ lớp đầu thì lỗi của client bị báo thành 500, như thể server hỏng.

## Chỗ hay sai

**Quên `@Valid`.** Không có thông báo nào. Gửi ghi chú chỉ gồm một dấu cách, server vẫn nhận (`id` của bạn có thể khác):

```json
{"id":2,"spentOn":"2026-12-20","note":" ","amount":5}
```

Các luật nằm trên record nhưng không ai đọc. Viết luật xong, luôn gửi thử một request sai.

**Trả thẳng entity ra ngoài.** Hôm nay `Expense` chưa có gì bí mật. Sau này bảng người dùng có cột mật khẩu đã băm, trả entity là lộ luôn cột đó. Với `ExpenseResponse`, trường nào ra ngoài là do bạn chọn.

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

Bạn đã đúng khi request đầu trả về một `id` **mới**:

```json
{"id":3,"spentOn":"2026-12-22","note":"Bun cha","amount":50000}
```

Request thứ hai trả 400, và khoản số 1 không bị bún chả ghi đè. Câu trả lời 400 chưa nói trường nào sai. Bài sau sửa chỗ đó.

## Tự kiểm tra

::::deep[Vì sao `amount` trong `ExpenseRequest` là `Long` mà không phải `long`?]
`long` không bao giờ là `null`, nên `@NotNull` không có gì để bắt. Với `Long`, thiếu trường trong JSON thì giá trị là `null` và luật báo đúng tên trường.
::::

::::deep[Vì sao luật "không được ở tương lai" vẫn nằm trong service?]
Luật này cần biết hôm nay là ngày nào theo giờ Việt Nam, và service đang giữ `Clock` cho việc đó. Annotation hợp với luật chỉ cần nhìn vào chính giá trị.
::::

::::deep[Trang web đã kiểm tra form trước khi gửi. Server có cần kiểm tra nữa không?]
Có. Bất kỳ ai cũng gửi được request thẳng tới API mà không qua trang web, như bạn vừa làm. Kiểm tra ở trang web chỉ để người dùng tiện hơn.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao không dùng thẳng entity làm request và response?]{level=junior}
**Vì entity mô tả bảng, còn DTO mô tả những gì client được gửi và được thấy. Hai thứ đó thay đổi vì lý do khác nhau.**

Nhận thẳng entity thì client gửi được cả trường không dành cho họ, như `id` hay chủ sở hữu. Trả thẳng entity thì dễ lộ cột nhạy cảm, và đổi tên cột là làm hỏng client. Cái giá của DTO là thêm vài dòng chuyển đổi.
:::
