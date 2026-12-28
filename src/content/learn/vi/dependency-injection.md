---
title: Dependency injection
goal: Tách phần cất dữ liệu ra một class riêng, và để Spring đưa nó tới nơi cần dùng.
minutes: 25
---

Mai bạn viết thêm trang báo cáo, và nó cần các khoản chi. Nhưng cái `Map` đang nằm trong `ExpenseController` với chữ `private`. Cho trang báo cáo tự `new` một `Map` riêng thì nó có một cuốn sổ trống. Khoản chi ghi ở controller không bao giờ sang tới đó.

Phải tách phần cất dữ liệu ra ngoài, rồi cho cả hai cùng dùng một cái.

## Dọn dữ liệu ra khỏi controller

Tạo `ExpenseRepository` trong package `expense`. Code bên trong chuyển nguyên từ controller sang:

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

`List.copyOf` đưa ra một bản chép không sửa được, để bên ngoài không lỡ tay đổi cuốn sổ.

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

Object mà một class cần để làm việc gọi là dependency của nó. Controller giờ không tự tạo dependency nữa, nó chỉ ghi ở constructor là "tôi cần một `ExpenseRepository`" rồi chờ người đưa tới. Cách làm này tên là dependency injection, viết tắt DI. Giống đầu bếp trong quán nói cần thịt với rau, còn ai đi chợ thì đầu bếp không phải biết.

## Người đi chợ là Spring

Bạn không viết `new ExpenseController(…)` ở đâu cả, vậy Spring biết phải đưa gì vào constructor bằng cách nào?

Java cho phép chương trình hỏi về chính các class của nó, gọi là reflection. Dòng đầu của `main` dưới đây hỏi constructor của `ExpenseController` cần gì. Những dòng sau là việc Spring làm thay bạn. Bấm từng dòng, để ý số `#` của repository:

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

Controller ghi số 1, trang báo cáo đọc ra số 1, vì hai bên giữ tham chiếu tới cùng một repository.

Lúc khởi động Spring làm đúng như vậy. Nó tìm các class có nhãn `@RestController`, `@Repository`. Định tạo `ExpenseController` thì nó đọc constructor, thấy cần `ExpenseRepository`, nên tạo repository trước rồi đưa vào. Xong nó giữ cả hai tới khi ứng dụng dừng. Phần giữ các object này gọi là container, và mỗi object trong đó gọi là một bean.

Nếu quên nhãn `@Repository`, code vẫn biên dịch nhưng ứng dụng không khởi động được:

```text
Parameter 0 of constructor in com.example.expenses.expense.ExpenseController required a bean of type 'com.example.expenses.expense.ExpenseRepository' that could not be found.
```

Câu này dài mà đọc được: tham số đầu tiên (đếm từ 0) của constructor cần một `ExpenseRepository`, và container không có. Xem class đó đã có nhãn chưa, có nằm trong package gốc không.

Đáng ngại hơn là khi bạn quen tay viết `new ExpenseRepository()` trong controller. Không có lỗi nào được báo. Chỉ là lại có hai cuốn sổ như lúc đầu, ghi bên này thì bên kia không thấy.

## Một object cho mọi người

Mặc định mỗi bean chỉ có một object, gọi là singleton. Một nghìn người gửi request thì vẫn là controller đó, repository đó. Với cuốn sổ thì đây là điều ta muốn.

Nhưng nó cũng có nghĩa là đừng cất dữ liệu riêng của một request, như tên người đang gọi, vào trường của controller. Request khác chạy cùng lúc sẽ ghi đè lên.

Spring còn vài cách đưa dependency vào, bạn sẽ thấy trong code cũ. Khoá học này dùng constructor, vì trường để `final` được, và ai tự tạo controller mà quên đưa repository thì code không biên dịch.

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
Bạn tự gọi `new ExpenseController(…)` và đưa đồ giả vào. Nếu controller tự `new` repository bên trong thì không thay được.
::::

## Khi phỏng vấn hỏi

:::interview[Dependency injection là gì, vì sao nên nhận qua constructor?]{level=junior}
**Class nhận object nó cần từ bên ngoài thay vì tự tạo. Qua constructor thì thiếu là không tạo được, và trường để `final` được.**

Trong Spring, container tạo các bean và đưa chúng vào constructor. Việc giao quyền tạo và nối object cho framework gọi là inversion of control (IoC), còn DI là cách Spring thực hiện ý đó. Khi viết test, bạn tự đưa đồ giả vào mà không cần Spring.
:::
