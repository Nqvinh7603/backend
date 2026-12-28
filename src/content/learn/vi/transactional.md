---
title: "@Transactional"
goal: Gộp nhiều thao tác với database trong một hàm Java thành một việc, và biết lúc nào nó không chạy.
minutes: 30
---

Bạn muốn gộp nhóm "Coffee" vào nhóm "Food". Có hai việc: chuyển mọi khoản chi sang Food, rồi xoá Coffee. App dừng ngay sau việc đầu thì khoản chi đã chuyển, còn nhóm rỗng thì ở lại. Ở bài [Transaction](https://steelreed.com/learn/transaction/) bạn chữa bằng `BEGIN` và `COMMIT`. Giờ hai việc nằm trong một hàm Java.

## Nói dễ hiểu

Ghi **`@Transactional`** lên một hàm là nhờ Spring làm ba việc:

- Trước khi hàm chạy: mở transaction.
- Hàm chạy xong: `COMMIT`.
- Hàm ném lỗi: `ROLLBACK`.

Không có nó thì mỗi lần gọi `save` hay `delete` của repository là một transaction riêng, xong câu nào chốt câu đó.

## Viết thử

Trong package `category`, tạo `MergeResponse.java`:

```java file="src/main/java/com/example/expenses/category/MergeResponse.java"
package com.example.expenses.category;

// ...

public record MergeResponse(CategoryResponse category, int movedExpenses) {
}
```

Thêm vào `ExpenseRepository` một câu chuyển nhóm:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
@Modifying
@Query("update Expense e set e.category = :target where e.category = :source")
int moveToCategory(Category source, Category target);
```

- `@Query`: lúc khởi động, Spring Data đọc câu này và dùng nó làm thân hàm. Đây là **JPQL**, giống SQL nhưng viết theo tên class và tên trường Java. `:source` nhận giá trị của tham số cùng tên.
- `@Modifying`: báo cho Spring Data biết câu này sửa dữ liệu. Kết quả là số dòng đã sửa.

Trong `CategoryService`, nhận thêm `ExpenseRepository` qua constructor, rồi viết:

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

Import `org.springframework.transaction.annotation.Transactional`. `Logger` và `LoggerFactory` lấy từ `org.slf4j`.

Thêm vào `CategoryController`:

```java file="src/main/java/com/example/expenses/category/CategoryController.java"
@PostMapping("/{id}/merge-into/{otherId}")
public MergeResponse merge(@PathVariable Long id, @PathVariable Long otherId) {
    return categoryService.merge(id, otherId);
}
```

Hàm sửa khoản chi trong `ExpenseService` cũng ngắn đi:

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

## Bên trong máy

Annotation chỉ là một cái nhãn. Lúc khởi động, Spring thấy `CategoryService` có hàm mang nhãn này nên tạo thêm một object đứng trước nó, gọi là **proxy** (người đại diện), cùng ý với object thế chỗ của Hibernate ở bài trước. Controller nhận proxy, không nhận object thật. Tự viết một cái sẽ như sau:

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

Lần gọi cuối không có `BEGIN`. `mergeAll` đang chạy bên trong object thật và gọi `merge` của chính nó, nên không đi qua proxy.

Đây là log thật của một lần gộp, đã rút gọn. Muốn xem trên máy mình, thêm `logging.level.org.springframework.orm.jpa=debug` vào `application.properties`:

```text
Creating new transaction with name [com.example.expenses.category.CategoryService.merge]
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
update expense e1_0 set category_id=? where e1_0.category_id=?
Initiating transaction commit
delete from category where id=?
```

Câu `delete` đi **sau** dòng "Initiating transaction commit". Hibernate gom các lần sửa và xoá entity lại, rồi thường gửi chúng ngay trước `COMMIT`. Cũng lúc đó, nó so từng entity đã đọc với bản chép lúc đọc lên, khác chỗ nào thì gửi `UPDATE`. Vì vậy `update` ở trên không cần `save`.

Hai repository dùng chung được một transaction vì Spring gắn kết nối database vào luồng đang chạy request.

## Chỗ hay sai

**Quên `@Transactional` khi ghi nhiều lần.** Giả sử hàm gộp chuyển từng khoản bằng `save`, không có annotation:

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

Chạy thật thì khoản chi đã sang Food, còn nhóm Coffee vẫn đó. Mỗi `save` đã tự `COMMIT`.

**Gọi hàm `@Transactional` từ một hàm khác trong cùng class.** Đó là `mergeAll` ở trên. Không có lỗi nào được báo. Hãy đặt annotation lên hàm mà bên ngoài gọi vào, hoặc chuyển hàm kia sang class khác.

**Tưởng lỗi nào cũng rollback.** Mặc định Spring chỉ rollback với `RuntimeException` và `Error`. Checked exception như `IOException` thì nó vẫn `COMMIT`. Cần khác thì ghi `@Transactional(rollbackFor = Exception.class)`. Bạn tự `catch` rồi bỏ qua lỗi thì proxy không thấy gì, và cũng `COMMIT`.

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
Request trả 500, trong log có `No active transaction for update or delete query`. Câu `@Modifying` không chịu chạy khi chưa có transaction. Lỗi này may mắn, vì nó lộ ra ngay.
::::

::::deep[Vì sao không nên gửi email ở giữa hàm `@Transactional`?]
Email đã gửi thì `ROLLBACK` không lấy lại được. Trong lúc chờ máy chủ email, transaction còn giữ khoá và giữ một kết nối database, nên request khác phải chờ.
::::

::::deep[Vì sao `private` không hợp với `@Transactional`?]
Proxy là class con và ghi đè hàm để chen `BEGIN` vào. Hàm `private` thì class con không ghi đè được, nên annotation bị bỏ qua.
::::

## Khi phỏng vấn hỏi

:::interview[@Transactional hoạt động thế nào, và khi nào nó không có tác dụng?]{level=junior}
**Spring đặt một proxy trước object thật. Proxy mở transaction, gọi hàm, rồi commit, hoặc rollback khi có RuntimeException.**

Lời gọi không đi qua proxy thì không có transaction. Hay gặp nhất là một hàm gọi hàm khác trong cùng class. Checked exception thì mặc định không rollback.
:::
