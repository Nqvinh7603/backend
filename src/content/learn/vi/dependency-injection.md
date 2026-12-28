---
title: Dependency injection
goal: Tách phần cất dữ liệu ra một class riêng, và để Spring đưa nó tới nơi cần dùng.
minutes: 25
---

`ExpenseController` đang làm hai việc: nghe request và cất dữ liệu. Mai bạn viết thêm trang báo cáo, nó cũng cần các khoản chi đó. Nhưng `Map` nằm trong controller với chữ `private`, và mỗi class tự `new` một cái thì có hai cuốn sổ khác nhau.

## Nói dễ hiểu

Object mà một class cần để làm việc gọi là **dependency** của nó. **Dependency injection** (DI) nghĩa là class nhận dependency từ ngoài đưa vào, thay vì tự `new`.

Giống như đầu bếp trong quán. Đầu bếp nói mình cần thịt và rau, và có người mang tới. Ai mua, mua ở đâu, đầu bếp không cần biết.

Trong Spring, người mang tới là **container**: phần giữ mọi object của ứng dụng. Mỗi object nó tạo và giữ gọi là một **bean**.

## Viết thử

**Tạo `ExpenseRepository`** trong package `expense`. Đây là phần cất dữ liệu, chuyển nguyên từ controller sang:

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

`@Repository` báo cho Spring lúc khởi động: tạo một object của class này và giữ lại. Tên nhãn nói thêm cho người đọc rằng class này lo việc cất dữ liệu. `List.copyOf` đưa ra một bản chép không sửa được.

**Sửa `ExpenseController`**: bỏ hai trường cũ, nhận repository qua constructor.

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

Chạy lại và gửi các request trong `requests.http`. Kết quả y như trước. Client không biết bên trong đã đổi.

## Bên trong máy

Bạn không viết `new ExpenseController(…)` ở đâu cả. Vậy Spring biết phải đưa gì vào constructor bằng cách nào? Java cho phép một chương trình hỏi về chính các class của nó, gọi là **reflection**. Dòng đầu của `main` dưới đây làm việc đó. Phần còn lại là việc Spring làm thay bạn. Bấm từng dòng, để ý số `#` của repository:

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

Lúc khởi động, Spring làm như sau:

1. Tìm các class có nhãn `@RestController`, `@Repository`…
2. Định tạo `ExpenseController` thì đọc constructor, thấy cần `ExpenseRepository`.
3. Tạo `ExpenseRepository` trước, rồi đưa vào constructor.
4. Giữ cả hai cho tới khi ứng dụng dừng. Class nào khác cần repository thì nhận đúng object đó.

Mặc định mỗi bean chỉ có **một** object, gọi là **singleton**. Mọi request của mọi người dùng chung nó. Vì vậy đừng cất dữ liệu riêng của một request, như tên người đang gọi, vào trường của controller. Request khác chạy cùng lúc sẽ ghi đè.

Vì sao nhận qua constructor? Trường được `final`, và ai quên đưa repository vào thì code không biên dịch được.

## Chỗ hay sai

**Quên dán nhãn.** Bỏ `@Repository` thì code vẫn biên dịch, nhưng ứng dụng không khởi động được:

```text
Parameter 0 of constructor in com.example.expenses.expense.ExpenseController required a bean of type 'com.example.expenses.expense.ExpenseRepository' that could not be found.
```

Đọc là: tham số đầu tiên (đếm từ 0) của constructor cần một `ExpenseRepository`, mà container không có. Xem class đó đã có nhãn chưa, có nằm trong package gốc không.

**Tự `new` trong controller.** `new ExpenseRepository()` tạo ra một cuốn sổ thứ hai, trống trơn. Không có lỗi nào được báo, chỉ là dữ liệu ghi ở chỗ này không thấy ở chỗ kia.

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
