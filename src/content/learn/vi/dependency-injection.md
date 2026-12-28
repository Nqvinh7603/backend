---
title: Dependency injection
goal: Tách phần cất dữ liệu ra một class riêng, và để Spring đưa nó tới nơi cần dùng.
minutes: 25
---

Mai bạn viết thêm trang báo cáo, và nó cần các khoản chi. Nhưng `Map` chứa các khoản chi là trường `private` của `ExpenseController`, class khác không đọc được. Nếu trang báo cáo tự `new` một `Map` riêng thì `Map` đó trống, và khoản chi lưu ở controller không bao giờ có trong đó.

Cách giải quyết là tách phần lưu dữ liệu ra một class riêng, rồi cho controller và trang báo cáo dùng chung một object của class đó.

## Class @Repository giữ dữ liệu thay cho controller

Tạo `ExpenseRepository` trong package `expense`. Repository là tên thường dùng cho class chuyên lưu và lấy dữ liệu. Code bên trong chuyển nguyên từ controller sang:

```java
package com.example.expenses.expense;

// ...

/** Keeps the expenses in memory. Spring creates one object of this class and hands it to whoever asks for it. */
@Repository
public class ExpenseRepository {

    private final Map<Long, Expense> expenses = new ConcurrentHashMap<>();
    private final AtomicLong lastId = new AtomicLong();

    public List<Expense> findAll() {
        return List.copyOf(expenses.values());
    }

    public Expense findById(Long id) {
        return expenses.get(id);
    }

    public Expense save(Expense expense) {
        Long id = lastId.incrementAndGet();
        Expense saved = new Expense(id, expense.spentOn(), expense.note(), expense.amount());
        expenses.put(id, saved);
        return saved;
    }

    public void deleteById(Long id) {
        expenses.remove(id);
    }
}
```

`List.copyOf` trả về một bản sao không sửa được, để code bên ngoài không vô tình thêm hay xoá khoản chi.

Trong `ExpenseController`, bỏ hai trường cũ và nhận repository qua constructor:

```java
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseRepository expenses;

    public ExpenseController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }

    @GetMapping
    public List<Expense> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenses.findAll().stream()
                .filter(expense -> expense.amount() >= minAmount)
                .toList();
    }

    @GetMapping("/{id}")
    public Expense get(@PathVariable Long id) {
        return expenses.findById(id);
    }

    @PostMapping
    public Expense create(@RequestBody Expense request) {
        return expenses.save(request);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        expenses.deleteById(id);
    }
}
```

Chạy lại và gửi các request trong `requests.http`. Kết quả y như trước, client không biết bên trong đã đổi.

Object mà một class cần để làm việc gọi là dependency của nó. `ExpenseController` cần `ExpenseRepository`, nhưng giờ không tự tạo nó nữa. Controller khai báo tham số đó ở constructor, và code bên ngoài tạo object rồi truyền vào. Cách làm này tên là dependency injection, viết tắt DI.

## Spring tạo bean và truyền vào constructor

Bạn không viết `new ExpenseController(…)` ở đâu cả. Spring gọi constructor đó thay bạn, và nó biết phải truyền gì vào nhờ reflection. Reflection là tính năng của Java cho phép chương trình đọc thông tin về class lúc đang chạy, ví dụ constructor nhận tham số kiểu gì.

Dòng đầu của `main` dưới đây in ra constructor của `ExpenseController`. Những dòng sau tự làm bằng tay những việc Spring làm thay bạn. Bấm từng dòng, để ý số `#` của repository:

```java trace
class ExpenseRepository {
    int saved = 0;
}

class ExpenseController {
    final ExpenseRepository expenses;

    public ExpenseController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }
}

class ReportController {
    final ExpenseRepository expenses;

    public ReportController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }
}

public class Main {
    public static void main(String[] args) {
        IO.println(ExpenseController.class.getConstructors()[0]);
        ExpenseRepository repository = new ExpenseRepository();
        ExpenseController controller = new ExpenseController(repository);
        ReportController report = new ReportController(repository);
        controller.expenses.saved = 1;
        IO.println(report.expenses.saved);
    }
}
```

```output
public ExpenseController(ExpenseRepository)
1
```

Code gán `saved` bằng 1 qua controller, rồi đọc qua trang báo cáo cũng ra 1, vì hai bên giữ tham chiếu tới cùng một repository.

Lúc khởi động, Spring làm đúng như vậy. Nó tìm các class có nhãn (annotation) `@RestController`, `@Repository`. Trước khi tạo `ExpenseController`, nó đọc constructor, thấy cần `ExpenseRepository`, nên tạo repository trước rồi truyền vào. Sau đó Spring giữ cả hai object tới khi ứng dụng dừng. Phần của Spring tạo và giữ các object này gọi là container, và mỗi object trong đó gọi là một bean.

Nếu quên nhãn `@Repository`, code vẫn biên dịch nhưng ứng dụng không khởi động được:

```text
Parameter 0 of constructor in com.example.expenses.expense.ExpenseController required a bean of type 'com.example.expenses.expense.ExpenseRepository' that could not be found.
```

Thông báo này nghĩa là tham số đầu tiên (đếm từ 0) của constructor cần một bean kiểu `ExpenseRepository`, nhưng container không có. Hãy kiểm tra class đó đã có nhãn chưa, và có nằm trong package gốc hoặc package con của nó không.

Một lỗi khó phát hiện hơn là tự viết `new ExpenseRepository()` trong controller. Ứng dụng vẫn chạy, nhưng có hai repository, mỗi cái giữ một `Map` riêng, nên khoản chi lưu ở controller không hiện ở trang báo cáo.

## Bean mặc định là singleton, mọi request dùng chung

Mặc định Spring chỉ tạo một object cho mỗi bean, gọi là singleton. Một nghìn người gửi request thì tất cả vẫn dùng chung một controller và một repository. Nhờ vậy mọi request đều thấy cùng một danh sách khoản chi.

Vì object được dùng chung, đừng lưu dữ liệu riêng của một request, ví dụ tên người đang gọi, vào trường của controller. Request khác chạy cùng lúc sẽ ghi đè lên.

Spring còn vài cách đưa dependency vào, bạn sẽ thấy trong code cũ. Khoá học này dùng constructor vì trường khai báo `final` được, và quên truyền repository thì code không biên dịch.

## Tự làm

1. Tách repository như trên, chạy lại, gửi `POST` rồi `GET`. Đúng khi khoản vừa ghi hiện ra.
2. Thêm `IO.println("Create controller");` vào constructor của controller. Trong repository, viết constructor `public ExpenseRepository()` in ra `Create repository`.
3. Chạy lại và xem log. Đúng khi `Create repository` đứng trước `Create controller`.
4. Gửi ba request nữa. Đúng khi hai dòng đó không hiện thêm lần nào.
5. Xoá hai dòng in. Bỏ `@Repository`, chạy, đọc thông báo lỗi, rồi trả nhãn lại.
6. Commit.

## Tự kiểm tra

::::deep[Vì sao `Create repository` in ra trước, dù bạn không dặn thứ tự?]
Constructor của controller cần một repository. Spring phải có nó rồi mới gọi được constructor đó.
::::

::::deep[Có 1.000 người gửi request thì có mấy object `ExpenseController`?]
Một. Mỗi request chạy trên một luồng, và các luồng gọi vào cùng một object.
::::

::::deep[Muốn thử controller với một repository giả, DI giúp gì?]
Bạn tự gọi `new ExpenseController(…)` và truyền repository giả vào. Nếu controller tự `new` repository bên trong thì không thay được.
::::

## Khi phỏng vấn hỏi

:::interview[Dependency injection là gì, vì sao nên nhận qua constructor?]{level=junior}
**Dependency injection là cách để class nhận object nó cần từ bên ngoài thay vì tự tạo. Nhận qua constructor thì không thể tạo object khi thiếu dependency, và trường khai báo `final` được.**

Trong Spring, container tạo các bean và đưa chúng vào constructor. Việc giao quyền tạo và nối object cho framework gọi là inversion of control (IoC), còn DI là cách Spring thực hiện ý đó. Khi viết test, bạn tự truyền object giả vào constructor mà không cần chạy Spring.
:::
