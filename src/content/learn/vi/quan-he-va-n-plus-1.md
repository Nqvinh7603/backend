---
title: Quan hệ và N+1
goal: Nối khoản chi với nhóm chi, và phát hiện một request đang gửi quá nhiều câu SQL.
minutes: 45
---

Khoản chi cần có nhóm. Phía database bạn đã có khoá ngoại. Phía Java có một cách khai báo ngắn, chạy đúng ngay lần đầu. Nhưng lấy danh sách 4 khoản chi thì database nhận 4 câu SQL, và số đó tăng theo dữ liệu.

## Nói dễ hiểu

Trong bảng, khoản chi giữ con số `category_id`. Trong Java, nó giữ tham chiếu tới object `Category`. Hibernate đổi qua lại giữa hai thứ đó.

**N+1** là khi app gửi một câu lấy danh sách, rồi thêm N câu để lấy phần đi kèm. Giống đi chợ mua bốn món mà cứ xong một món lại chạy về nhà. Từng chuyến không lâu, cộng lại mới lâu.

## Viết thử

**Bước 1: thêm bảng.** Tạo `V2__create_category.sql` cạnh `V1`:

```sql file="src/main/resources/db/migration/V2__create_category.sql"
create table category (
    id   bigint generated always as identity primary key,
    name varchar(50) not null
);

-- Expenses written before this migration keep category_id = null.
alter table expense add column category_id bigint references category (id);

create index expense_category_id_idx on expense (category_id);
```

`create index` giúp tìm khoản chi theo nhóm. PostgreSQL không tự tạo index cho khoá ngoại.

**Bước 2: tạo package `category`** với ba lớp như bạn đã quen:

```java file="src/main/java/com/example/expenses/category/Category.java"
package com.example.expenses.category;

// ...

@Entity
public class Category {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    protected Category() {
    }

    public Category(String name) {
        this.name = name;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }
}
```

```java file="src/main/java/com/example/expenses/category/CategoryRepository.java"
package com.example.expenses.category;

// ...

public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findAllByOrderByName();

    boolean existsByName(String name);
}
```

```java file="src/main/java/com/example/expenses/category/CategoryRequest.java"
package com.example.expenses.category;

// ...

public record CategoryRequest(@NotBlank @Size(max = 50) String name) {
}
```

```java file="src/main/java/com/example/expenses/category/CategoryResponse.java"
package com.example.expenses.category;

public record CategoryResponse(Long id, String name) {

    public static CategoryResponse from(Category category) {
        return new CategoryResponse(category.getId(), category.getName());
    }
}
```

`existsByName` hỏi "có dòng nào mang tên này không".

```java file="src/main/java/com/example/expenses/category/CategoryService.java"
package com.example.expenses.category;

// ...

@Service
public class CategoryService {

    private final CategoryRepository categories;

    public CategoryService(CategoryRepository categories) {
        this.categories = categories;
    }

    public List<CategoryResponse> list() {
        return categories.findAllByOrderByName().stream()
                .map(CategoryResponse::from)
                .toList();
    }

    public CategoryResponse create(CategoryRequest request) {
        String name = request.name().strip();
        if (categories.existsByName(name)) {
            throw new ConflictException("You already have a category named " + name);
        }
        return CategoryResponse.from(categories.save(new Category(name)));
    }
}
```

```java file="src/main/java/com/example/expenses/category/CategoryController.java"
package com.example.expenses.category;

// ...

@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    private final CategoryService categoryService;

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    public List<CategoryResponse> list() {
        return categoryService.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryResponse create(@Valid @RequestBody CategoryRequest request) {
        return categoryService.create(request);
    }
}
```

Trong `common`, tạo `ConflictException`, rồi thêm hai hàm vào `ApiExceptionHandler`:

```java file="src/main/java/com/example/expenses/common/ConflictException.java"
package com.example.expenses.common;

public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
```

```java file="src/main/java/com/example/expenses/common/ApiExceptionHandler.java"
    @ExceptionHandler
    public ProblemDetail handleConflict(ConflictException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    }

    // Two requests at the same moment can both pass a check in the service. The constraint in the database stops one.
    @ExceptionHandler
    public ProblemDetail handleBrokenConstraint(DataIntegrityViolationException e) {
        log.warn("The database refused a change: {}", e.getMostSpecificCause().getMessage());
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "This change conflicts with existing data");
    }
```

`409 Conflict` nghĩa là request đúng dạng nhưng đụng với dữ liệu đang có. Hàm thứ hai lo trường hợp chính database từ chối, như khi vi phạm khoá ngoại. Hai request cùng lúc vẫn có thể cùng lọt qua `existsByName`. Bài Dữ liệu của ai người nấy xem thêm ràng buộc `unique` để chặn.

**Bước 3: nối `Expense` với `Category`.** Trong `Expense`, thêm trường và hàm đọc, sửa constructor và `update`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    // null means "not in any category yet"
    @ManyToOne
    private Category category;

    // ...

    public Expense(Category category, LocalDate spentOn, String note, long amount) {
        this.category = category;
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public void update(Category category, LocalDate spentOn, String note, long amount) {
        this.category = category;
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public Category getCategory() {
        return category;
    }
```

`@ManyToOne`: nhiều khoản chi thuộc một nhóm. Hibernate đọc nó lúc khởi động, và ghép trường `category` với cột `category_id`.

Hai DTO thêm một trường mỗi bên:

```java file="src/main/java/com/example/expenses/expense/ExpenseRequest.java"
package com.example.expenses.expense;

// ...

/** amount is a Long, not a long: only an object can be null, and null is how @NotNull sees a missing field. */
public record ExpenseRequest(
        @NotNull LocalDate spentOn,
        @NotBlank @Size(max = 200) String note,
        @NotNull @Positive Long amount,
        Long categoryId) {
}
```

```java file="src/main/java/com/example/expenses/expense/ExpenseResponse.java"
package com.example.expenses.expense;

// ...

public record ExpenseResponse(Long id, LocalDate spentOn, String note, long amount, CategoryResponse category) {

    public static ExpenseResponse from(Expense expense) {
        Category category = expense.getCategory();
        return new ExpenseResponse(
                expense.getId(),
                expense.getSpentOn(),
                expense.getNote(),
                expense.getAmount(),
                category == null ? null : CategoryResponse.from(category));
    }
}
```

`a ? b : c`: `a` đúng thì lấy `b`, sai thì `c`.

`ExpenseService` tìm nhóm trước khi ghi:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    private final ExpenseRepository expenses;
    private final CategoryRepository categories;
    private final Clock clock;

    public ExpenseService(ExpenseRepository expenses, CategoryRepository categories, Clock clock) {
        this.expenses = expenses;
        this.categories = categories;
        this.clock = clock;
    }

    // ...

    public ExpenseResponse create(ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Category category = findCategory(request.categoryId());
        Expense expense = new Expense(category, request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }

    public ExpenseResponse update(Long id, ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Expense expense = find(id);
        expense.update(findCategory(request.categoryId()), request.spentOn(), request.note(), request.amount());
        expenses.save(expense);
        return ExpenseResponse.from(expense);
    }

    // ...

    private Category findCategory(Long categoryId) {
        if (categoryId == null) {
            return null;
        }
        return categories.findById(categoryId)
                .orElseThrow(() -> new InvalidFieldException("categoryId", "is not one of your categories"));
    }
```

**Bước 4: tạo dữ liệu.** Gửi lần lượt, `id` của bạn khác thì thay cho đúng:

```http file="requests.http"
### Ba nhóm: gửi ba lần, đổi tên thành Transport, rồi Coffee
POST http://localhost:8080/api/categories
Content-Type: application/json

{"name": "Food"}

### Xếp nhóm cho ba khoản đang có
PUT http://localhost:8080/api/expenses/1
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}

###
PUT http://localhost:8080/api/expenses/2
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000, "categoryId": 2}

###
PUT http://localhost:8080/api/expenses/4
Content-Type: application/json

{"spentOn": "2026-12-23", "note": "Iced milk coffee", "amount": 29000, "categoryId": 3}

### Khoản thứ tư
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-24", "note": "Bun cha", "amount": 50000, "categoryId": 1}
```

## Bên trong máy

Gửi `GET http://localhost:8080/api/expenses` rồi đọc log. Kết quả đúng, nhưng có **bốn** câu SQL:

```text
select e1_0.id,e1_0.amount,e1_0.category_id,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
```

Câu đầu chỉ hỏi bảng `expense`, nên Hibernate nhận về các con số `category_id`. Mặc định `@ManyToOne` là **EAGER**: phải có object đi kèm ngay. Nên nó hỏi từng nhóm.

Bốn khoản chi mà chỉ thêm ba câu, vì phở và bún chả cùng nhóm. Trong một phiên làm việc với database, gọi là **session**, Hibernate nhớ những object đã đọc. Vậy số câu là 1 cộng số nhóm **khác nhau**.

### Bước 5: đổi sang LAZY

**LAZY** nghĩa là khoan lấy, khi nào có người đọc mới lấy. Sửa trong `Expense`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    @ManyToOne(fetch = FetchType.LAZY)
    private Category category;
```

Chạy lại, gọi lại. Lần này ra `500`, và log ghi:

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [com.example.expenses.category.Category#1] - no session
```

Hibernate đặt vào `category` một object thế chỗ (**proxy**), chỉ biết mỗi `id`. Khi `ExpenseResponse.from` gọi `getName()`, nó mới đi hỏi database. Nhưng session đã đóng khi repository trả danh sách về, nên không còn đường để hỏi.

### Bước 6: nói rõ cần gì

LAZY đúng ở chỗ không lấy thừa. Chỗ nào cần nhóm thì nói ra:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // @EntityGraph loads the category in the same query. Without it, reading the category later fails: no session is open any more.
    @EntityGraph(attributePaths = "category")
    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);

    @Override
    @EntityGraph(attributePaths = "category")
    Optional<Expense> findById(Long id);
}
```

Spring Data đọc `@EntityGraph` và bảo Hibernate lấy luôn `category` trong cùng câu lệnh. Chạy lại, gọi lại, log còn **một** câu:

```text
select e1_0.id,e1_0.amount,c1_0.id,c1_0.name,e1_0.note,e1_0.spent_on from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
```

`LEFT JOIN` giữ lại cả khoản chi chưa có nhóm.

| Cách | Số câu SQL | Kết quả |
| --- | --- | --- |
| EAGER (mặc định) | 4 | Đúng, càng nhiều nhóm càng chậm |
| LAZY | 1 | Lỗi 500 |
| LAZY và `@EntityGraph` | 1 | Đúng |

## Chỗ hay sai

**Chữa lỗi `no session` bằng cách quay về EAGER**, hoặc bật `open-in-view=true`. Lỗi biến mất, còn N+1 lặng lẽ trở lại. Với `open-in-view=true`, session mở tới khi request xong, nên đọc tên từng nhóm lại gửi thêm từng câu.

**Không thấy N+1 vì máy mình ít dữ liệu.** Hãy đếm dòng `org.hibernate.SQL` mỗi khi viết một API trả danh sách.

## Tự làm

1. Làm đủ sáu bước. Sau bước 4, 5 và 6, gọi danh sách và tự đếm số câu SQL.
2. Xem kết quả cuối cùng:

```bash
curl http://localhost:8080/api/expenses
```

3. Gửi lại nhóm `Food`.
4. Thêm một khoản chi với `"categoryId": 99`.

Bạn đã đúng khi mỗi khoản chi có dạng này và log chỉ có một câu `select`:

```json
{"id":5,"spentOn":"2026-12-24","note":"Bun cha","amount":50000,"category":{"id":1,"name":"Food"}}
```

Nhóm `Food` gửi lại phải ra `409`. Nhóm số 99 phải ra `400` với trường `categoryId`.

## Tự kiểm tra

::::deep[Danh sách có 100 khoản chi thuộc 8 nhóm, `@ManyToOne` để mặc định. Có bao nhiêu câu SQL?]
9 câu: một câu lấy danh sách, tám câu lấy tám nhóm.
::::

::::deep[Vì sao JOIN một câu thường nhanh hơn nhiều câu nhỏ?]
Mỗi câu là một lượt đi về giữa app và database. Database ở máy khác thì cộng lại rất lâu.
::::

::::deep[Vì sao `ExpenseRequest` nhận `categoryId` mà không nhận cả object nhóm?]
Client chỉ cần nói thuộc nhóm nào. Nhận cả object thì phải quyết thêm: tên gửi lên khác tên đang lưu thì có sửa không.
::::

## Khi phỏng vấn hỏi

:::interview[N+1 là gì, bạn phát hiện và sửa thế nào?]{level=junior}
**Là một câu SQL lấy danh sách kéo theo N câu lấy dữ liệu liên quan. Phát hiện bằng cách đếm SQL trong log, sửa bằng cách lấy tất cả trong một câu JOIN.**

Với Spring Data JPA, để quan hệ là LAZY và thêm `@EntityGraph` hoặc `join fetch` ở truy vấn cần dữ liệu đó. Đổi sang EAGER không chữa được, vì truy vấn danh sách vẫn kéo theo từng câu một.
:::
