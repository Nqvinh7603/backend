---
title: DTO và kiểm tra dữ liệu vào
goal: Quyết định client được gửi gì, và chặn dữ liệu sai trước khi nó tới service.
minutes: 30
---

Khoản chi số 1 đang là phở bò, 45.000 đồng. Gửi thử một request thêm mới, nhưng nhét thêm `id` vào:

```http file="requests.http"
### Thêm mà lại thành sửa
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-20", "note": "Overwritten", "amount": 1}
```

Server trả `200`, và bát phở biến mất. Bài trước đã nói vì sao: `save` gặp object có sẵn `id` thì đi sửa dòng đó. Mình viết hàm để thêm, người gọi lại dùng nó để sửa, chỉ vì mình để họ điền cả ô `id`.

## Tờ phiếu chỉ có những ô được điền

Ở quầy ngân hàng, bạn điền vào tờ phiếu, còn cuốn sổ bên trong do nhân viên ghi. Phiếu không có ô "số dư" thì chẳng ai tự sửa được số dư của mình. API cũng cần tờ phiếu như vậy: một class chỉ để chở dữ liệu vào, một class chở dữ liệu ra, tách khỏi entity. Loại class này gọi là DTO (data transfer object).

Đã có phiếu thì kiểm tra phiếu luôn. Thêm thư viện validation vào `pom.xml` rồi bấm Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
```

Tạo hai record cạnh `Expense`. Với `import`, chọn tên bắt đầu bằng `jakarta.validation`:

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

Luật ghi ngay trên từng trường. `@NotBlank` đòi ít nhất một ký tự khác khoảng trắng. `@Size(max = 200)` khớp với `varchar(200)` trong bảng, `@Positive` là lớn hơn 0. Hai luật sau bỏ qua `null`, nên `amount` cần thêm `@NotNull`.

Controller nhận phiếu, trả phiếu. Hàm `delete` giữ nguyên:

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

`new Expense(…)` luôn tạo object chưa có `id`, nên `save` ở đây luôn là thêm mới. Người gọi có gửi `id` thì Jackson cũng bỏ qua, vì `ExpenseRequest` không có trường đó.

## Phiếu sai bị trả lại ở đâu

```mermaid
flowchart LR
    A["JSON"] --> B["Jackson tạo ExpenseRequest"]
    B --> C{"Đúng luật?"}
    C -->|"không"| D["400, hàm create không chạy"]
    C -->|"có"| E["Controller, Service"]
    E --> F["Expense và database"]
```

Thấy `@Valid` ở tham số, Spring đưa object vừa tạo cho thư viện Hibernate Validator. Nó cùng nhà với Hibernate nhưng không đụng tới database. Có luật nào sai thì Spring trả 400, và hàm `create` chưa hề được gọi.

Còn các annotation trên record thì vẫn chỉ là nhãn, phải có ai đi đọc. Đây là một bộ kiểm tra tí hon, dùng lại reflection. `getRecordComponents()` liệt kê các trường của record, `getAccessor().invoke(form)` lấy giá trị của một trường:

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

`@interface` tạo ra một annotation mới, `RUNTIME` giữ nó lại tới lúc chạy. Object sai vẫn được tạo bình thường, tới lúc `check` đi qua từng trường thì lỗi mới lộ.

Trong Spring, `@Valid` chính là lời gọi `check` đó. Quên nó thì không có gì nhắc bạn cả. Gửi ghi chú chỉ gồm một dấu cách, server vẫn nhận (`id` của bạn có thể khác):

```json
{"id":2,"spentOn":"2026-12-20","note":" ","amount":5}
```

Vì vậy viết luật xong thì gửi thử một request sai, thấy 400 mới tin.

## Kiểm tra hai lần có thừa không

Bảng đã có `check (amount > 0)` từ bài Flyway. Nếu chỉ dựa vào nó thì số tiền âm vẫn bị chặn, nhưng người gọi nhận 500 như thể server hỏng, trong khi họ mới là người gửi sai. Lớp ở API báo sớm và báo đúng. Lớp ở database thì chặn được cả câu SQL gõ tay. Nên giữ cả hai.

Chiều ra cũng có lý do tương tự. Hôm nay `Expense` chưa có gì bí mật, nhưng sau này bảng người dùng có cột mật khẩu đã băm, trả thẳng entity là lộ luôn cột đó. Với DTO, trường nào ra ngoài là do bạn chọn. Đổi lại, mỗi lần thêm trường bạn phải sửa thêm một hai chỗ.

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
