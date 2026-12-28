---
title: "@Transactional"
goal: Gộp nhiều thao tác với database trong một hàm Java thành một việc, và biết lúc nào nó không chạy.
minutes: 30
---

Bạn có hai nhóm Coffee và Food, giờ muốn gộp Coffee vào Food. Việc này có hai bước: chuyển hết khoản chi sang Food, rồi xoá Coffee. Cách dễ nghĩ ra nhất là một vòng lặp. Đoạn dưới đây cố ý ném lỗi giữa hai bước để giả lập mất điện:

```java
for (Expense expense : expenses.findByCategory(source)) {
    expense.moveTo(target);
    expenses.save(expense);
    moved++;
}
if (moved > 0) {
    throw new IllegalStateException("the power went out"); // between step 1 and step 2
}
categories.delete(source);
```

Chạy thật thì các khoản chi đã chuyển sang Food, còn nhóm Coffee rỗng chưa bị xoá, vì mỗi lần gọi `save` hay `delete` của repository là một transaction riêng, `COMMIT` ngay khi chạy xong. Ở bài [Transaction](https://steelreed.com/learn/transaction/) bạn đã gộp nhiều câu SQL bằng `BEGIN` và `COMMIT`. Trong Java, Spring gửi hai lệnh đó khi hàm có annotation `@Transactional`.

## Dùng @Transactional để gộp hai bước vào một transaction

Tạo `MergeResponse.java` trong package `category`:

```java file="src/main/java/com/example/expenses/category/MergeResponse.java"
package com.example.expenses.category;

// ...

public record MergeResponse(CategoryResponse category, int movedExpenses) {
}
```

Thay vì chuyển từng khoản, ta viết một câu chuyển hết, đặt trong `ExpenseRepository`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
@Modifying
@Query("update Expense e set e.category = :target where e.category = :source")
int moveToCategory(Category source, Category target);
```

Câu trong `@Query` là JPQL, giống SQL nhưng viết theo tên class và tên trường Java, và `:source` nhận giá trị của tham số cùng tên. `@Modifying` báo rằng câu này sửa dữ liệu, kết quả là số dòng đã sửa.

`CategoryService` nhận thêm `ExpenseRepository` qua constructor. Khi import, chọn `org.springframework.transaction.annotation.Transactional`, còn `Logger` và `LoggerFactory` lấy từ `org.slf4j`:

```java file="src/main/java/com/example/expenses/category/CategoryService.java"
private static final Logger log = LoggerFactory.getLogger(CategoryService.class);

private final CategoryRepository categories;
private final ExpenseRepository expenses;

public CategoryService(CategoryRepository categories, ExpenseRepository expenses) {
    this.categories = categories;
    this.expenses = expenses;
}

// ...

/** Moves every expense of one category into another, then deletes the empty one. Both happen, or neither. */
@Transactional
public MergeResponse merge(Long sourceId, Long targetId) {
    if (sourceId.equals(targetId)) {
        throw new InvalidFieldException("otherId", "must be a different category");
    }
    Category source = find(sourceId);
    Category target = find(targetId);
    int moved = expenses.moveToCategory(source, target);
    categories.delete(source);
    log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
    return new MergeResponse(CategoryResponse.from(target), moved);
}

private Category find(Long id) {
    return categories.findById(id)
            .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
}
```

`@Transactional` yêu cầu Spring mở transaction trước khi hàm chạy, `COMMIT` khi hàm chạy xong, `ROLLBACK` khi hàm ném lỗi. Hai repository dùng chung được một transaction, vì Spring gắn kết nối database vào luồng (thread) đang xử lý request.

Thêm đường dẫn vào `CategoryController`:

```java file="src/main/java/com/example/expenses/category/CategoryController.java"
@PostMapping("/{id}/merge-into/{otherId}")
public MergeResponse merge(@PathVariable Long id, @PathVariable Long otherId) {
    return categoryService.merge(id, otherId);
}
```

## @Transactional chạy qua proxy nên gọi nội bộ không có tác dụng

Annotation không tự mở được transaction. Lúc khởi động, Spring thấy `CategoryService` có hàm mang `@Transactional` nên tạo thêm một object bọc ngoài object thật, gọi là proxy, rồi đưa proxy cho controller. Nếu tự viết, proxy có dạng như sau:

```java run
class CategoryService {
    void merge(boolean broken) {
        System.out.println("  chuyển khoản chi");
        if (broken) {
            throw new IllegalStateException("mất điện");
        }
        System.out.println("  xoá nhóm rỗng");
    }

    void mergeAll() {
        merge(false);
    }
}

class TransactionProxy extends CategoryService {
    private final CategoryService real = new CategoryService();

    @Override
    void merge(boolean broken) {
        System.out.println("BEGIN");
        try {
            real.merge(broken);
        } catch (RuntimeException e) {
            System.out.println("ROLLBACK");
            throw e;
        }
        System.out.println("COMMIT");
    }

    @Override
    void mergeAll() {
        real.mergeAll();
    }
}

public class Main {
    public static void main(String[] args) {
        CategoryService service = new TransactionProxy();
        service.merge(false);
        try {
            service.merge(true);
        } catch (IllegalStateException e) {
            System.out.println("Controller nhận lỗi: " + e.getMessage());
        }
        service.mergeAll();
    }
}
```

```output
BEGIN
  chuyển khoản chi
  xoá nhóm rỗng
COMMIT
BEGIN
  chuyển khoản chi
ROLLBACK
Controller nhận lỗi: mất điện
  chuyển khoản chi
  xoá nhóm rỗng
```

Hai dòng cuối là kết quả của `mergeAll`, và không có `BEGIN` nào. Proxy chuyển lời gọi sang object thật, rồi `mergeAll` gọi `merge` của chính object đó, nên lần gọi `merge` này không đi qua proxy.

Đây là trường hợp `@Transactional` mất tác dụng hay gặp nhất, và Spring không báo lỗi. Cách sửa là đặt annotation lên hàm được class khác gọi (ở đây là `mergeAll`), hoặc chuyển `merge` sang class khác.

## @Transactional rollback với RuntimeException và Error

Trong code trên, proxy chỉ bắt `RuntimeException`. Spring thật cũng gần như vậy: mặc định nó rollback với `RuntimeException` và `Error`. Với checked exception (loại lỗi Java bắt bạn phải `catch` hoặc khai báo `throws`) như `IOException`, nó vẫn `COMMIT`. Muốn rollback với cả loại này thì ghi `@Transactional(rollbackFor = Exception.class)`.

Còn nếu bạn tự `catch` trong hàm rồi bỏ qua, proxy không thấy lỗi nào nên cũng `COMMIT`.

## Hibernate tự UPDATE entity đã sửa nhờ dirty checking

Dưới đây là log của một lần gộp thật, đã rút gọn. Muốn xem trên máy mình thì thêm `logging.level.org.springframework.orm.jpa=debug` vào `application.properties`:

```text
Creating new transaction with name [com.example.expenses.category.CategoryService.merge]
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
update expense e1_0 set category_id=? where e1_0.category_id=?
Initiating transaction commit
delete from category where id=?
```

Câu `delete` đi sau dòng "Initiating transaction commit", dù trong code nó được gọi trước đó. Hibernate, thư viện chạy bên dưới repository, gom các lần sửa và xoá entity lại, thường tới ngay trước `COMMIT` mới gửi. Cũng lúc đó, nó so từng entity đã đọc với bản sao giữ từ lúc đọc. Entity nào bị đổi thì nó gửi `UPDATE`. Cơ chế này gọi là dirty checking.

Nhờ vậy hàm sửa khoản chi trong `ExpenseService` bỏ được dòng `save`:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
// No save() here: inside a transaction, JPA notices the changed fields and writes them when it commits.
@Transactional
public ExpenseResponse update(Long id, ExpenseRequest request) {
    rejectFutureDate(request.spentOn());
    Expense expense = find(id);
    Category category = findCategory(request.categoryId());
    expense.update(category, request.spentOn(), request.note(), request.amount());
    return ExpenseResponse.from(expense);
}
```

Code ngắn hơn, nhưng người đọc lần đầu dễ tưởng bạn quên gọi `save`, nên dự án có dòng chú thích ở trên cùng.

## Tự làm

1. Thêm vào cuối `requests.http`. Ở bài trước, 3 là nhóm Coffee và 1 là Food. Id của bạn khác thì thay cho đúng:

```http file="requests.http"
### Gộp nhóm 3 vào nhóm 1
POST http://localhost:8080/api/categories/3/merge-into/1

### Xem các nhóm
GET http://localhost:8080/api/categories
```

2. Thêm dòng này vào giữa `moveToCategory` và `categories.delete`, chú thích lại các dòng phía sau nó trong hàm, rồi chạy lại app:

```java
throw new IllegalStateException("the power went out");
```

3. Gửi request gộp. Bạn nhận 500. Xem lại khoản chi: nó **vẫn ở nhóm cũ**, dù câu `UPDATE` đã chạy.
4. Trả code về như cũ, chạy lại và gửi lần nữa. Kết quả đúng có dạng:

```json
{"category":{"id":1,"name":"Food"},"movedExpenses":1}
```

Dùng dòng lệnh thì gõ `curl -i -X POST http://localhost:8080/api/categories/3/merge-into/1` (PowerShell: `curl.exe`).

## Tự kiểm tra

::::deep[Bỏ `@Transactional` khỏi `merge` bản cuối thì chuyện gì xảy ra?]
Request trả 500, trong log có `No active transaction for update or delete query`. Câu `@Modifying` không chịu chạy khi chưa có transaction. Lỗi này dễ phát hiện vì nó xuất hiện ngay lần gọi đầu tiên.
::::

::::deep[Vì sao không nên gửi email ở giữa hàm `@Transactional`?]
Email đã gửi thì `ROLLBACK` không lấy lại được. Trong lúc chờ máy chủ email, transaction còn giữ khoá và giữ một kết nối database, nên request khác phải chờ.
::::

::::deep[Vì sao `private` không hợp với `@Transactional`?]
Proxy là class con và ghi đè hàm để mở transaction trước khi gọi hàm thật. Hàm `private` thì class con không ghi đè được, nên annotation bị bỏ qua.
::::

## Khi phỏng vấn hỏi

:::interview[@Transactional hoạt động thế nào, và khi nào nó không có tác dụng?]{level=junior}
**Spring đặt một proxy trước object thật. Proxy mở transaction, gọi hàm, rồi commit, hoặc rollback khi có RuntimeException.**

Lời gọi không đi qua proxy thì không có transaction. Hay gặp nhất là một hàm gọi hàm khác trong cùng class. Checked exception thì mặc định không rollback.
:::
