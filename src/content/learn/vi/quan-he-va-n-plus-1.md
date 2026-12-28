---
title: Quan hệ và N+1
goal: Nối khoản chi với nhóm chi, và phát hiện một request đang gửi quá nhiều câu SQL.
minutes: 45
---

Ở chặng 3, khoản chi trỏ tới nhóm chi bằng khoá ngoại `category_id`. Giờ API cũng cần trả về nhóm của từng khoản chi. Phần này làm khá nhanh và kết quả đúng ngay. Vấn đề chỉ thấy được trong log: lấy danh sách 4 khoản chi mà database nhận 4 câu SQL, và càng nhiều nhóm thì số câu càng tăng.

Ta viết theo cách đơn giản nhất trước, rồi đếm số câu SQL và sửa.

## Tạo bảng category và API nhóm chi

Tạo `V2__create_category.sql` cạnh `V1`. PostgreSQL không tự tạo index cho khoá ngoại, nên ta tạo để tìm khoản chi theo nhóm cho nhanh:

```sql file="src/main/resources/db/migration/V2__create_category.sql"
create table category (
    id   bigint generated always as identity primary key,
    name varchar(50) not null
);

-- Expenses written before this migration keep category_id = null.
alter table expense add column category_id bigint references category (id);

create index expense_category_id_idx on expense (category_id);
```

Package `category` có đủ ba lớp controller, service, repository như bạn đã quen, kèm entity và hai DTO:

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

Hàm `existsByName` hỏi "có dòng nào mang tên này không". Trùng tên thì service ném một exception mới trong `common`:

```java file="src/main/java/com/example/expenses/common/ConflictException.java"
package com.example.expenses.common;

public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
```

Thêm hai hàm vào `ApiExceptionHandler`:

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

`409 Conflict` nghĩa là request đúng dạng nhưng đụng với dữ liệu đang có. Hàm thứ hai xử lý trường hợp chính database từ chối, như khi vi phạm khoá ngoại. Hai request gửi cùng lúc vẫn có thể cùng qua được bước kiểm tra `existsByName` và tạo ra hai nhóm trùng tên. Bài Dữ liệu của ai người nấy xem sẽ chặn việc này bằng ràng buộc `unique`.

## Nối Expense với Category bằng @ManyToOne

Trong bảng, khoản chi giữ con số `category_id`. Trong Java, nó giữ tham chiếu tới một object `Category`. Annotation `@ManyToOne` (nhiều khoản chi thuộc một nhóm) bảo Hibernate chuyển đổi giữa con số và object đó. Trong `Expense`, thêm trường và hàm đọc, sửa constructor và `update`:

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

Hai DTO thêm một trường mỗi bên. `a ? b : c` nghĩa là `a` đúng thì lấy `b`, sai thì lấy `c`:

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

Gửi lần lượt để có dữ liệu, `id` của bạn khác thì thay cho đúng:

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

## Đếm câu SQL trong log để phát hiện N+1

Gửi `GET http://localhost:8080/api/expenses`. Kết quả đúng, còn log thì có bốn câu:

```text
select e1_0.id,e1_0.amount,e1_0.category_id,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
```

Câu đầu chỉ hỏi bảng `expense`, nên Hibernate nhận về các con số `category_id`. Mặc định `@ManyToOne` là EAGER, nghĩa là đọc khoản chi thì phải có luôn object nhóm, nên Hibernate gửi thêm một câu SQL cho mỗi nhóm. Phở và bún chả cùng nhóm, mà trong một phiên làm việc với database (session) Hibernate nhớ những gì đã đọc, nên chỉ thêm ba câu. Có 50 nhóm thì thêm 50 câu.

Một câu lấy danh sách kéo theo N câu lấy dữ liệu liên quan, lỗi này gọi là N+1. Trên máy bạn dữ liệu ít nên API vẫn nhanh. Vì vậy mỗi khi viết API trả danh sách, hãy đếm dòng `org.hibernate.SQL` trong log.

## Đổi sang LAZY gây lỗi LazyInitializationException

Cách sửa nhiều người nghĩ tới đầu tiên là LAZY: chưa lấy nhóm vội, khi nào code đọc tới nhóm thì Hibernate mới lấy. Sửa trong `Expense`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    @ManyToOne(fetch = FetchType.LAZY)
    private Category category;
```

Chạy lại app và gửi lại request. Lần này API trả về `500`:

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [com.example.expenses.category.Category#1] - no session
```

Hibernate đặt vào `category` một object thế chỗ (proxy) chỉ biết mỗi `id`. Tới khi `ExpenseResponse.from` gọi `getName()`, proxy mới hỏi database để lấy tên, nhưng session đã đóng từ lúc repository trả danh sách về, nên sinh ra lỗi.

## Sửa N+1 bằng @EntityGraph

Tìm lỗi `no session` trên mạng, bạn sẽ thấy lời khuyên quay về EAGER hoặc bật `open-in-view=true` (giữ session mở tới hết request). Cả hai cách đều làm mất lỗi, nhưng N+1 trở lại. Nên giữ LAZY để không lấy dữ liệu thừa, và khai báo ngay tại câu truy vấn này rằng nó cần thêm `category`:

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

`@EntityGraph` bảo Hibernate lấy luôn `category` trong cùng câu lệnh. Log còn một câu, với `LEFT JOIN` để giữ cả khoản chưa có nhóm:

```text
select e1_0.id,e1_0.amount,c1_0.id,c1_0.name,e1_0.note,e1_0.spent_on from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
```

## Tự làm

1. Thử lần lượt ba bản: để mặc định, đổi sang LAZY, thêm `@EntityGraph`. Với mỗi bản, gọi danh sách và tự đếm số câu SQL.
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
Mỗi câu là một lượt đi về giữa app và database. Khi database nằm ở máy khác, thời gian của các lượt đó cộng lại rất lâu.
::::

::::deep[Vì sao `ExpenseRequest` nhận `categoryId` mà không nhận cả object nhóm?]
Client chỉ cần nói thuộc nhóm nào. Nếu nhận cả object, bạn phải quyết định thêm: khi tên gửi lên khác tên đang lưu thì có sửa tên nhóm không.
::::

## Khi phỏng vấn hỏi

:::interview[N+1 là gì, bạn phát hiện và sửa thế nào?]{level=junior}
**Là một câu SQL lấy danh sách kéo theo N câu lấy dữ liệu liên quan. Phát hiện bằng cách đếm SQL trong log, sửa bằng cách lấy tất cả trong một câu JOIN.**

Với Spring Data JPA, để quan hệ là LAZY và thêm `@EntityGraph` hoặc `join fetch` ở truy vấn cần dữ liệu đó. Đổi sang EAGER không chữa được, vì truy vấn danh sách vẫn kéo theo từng câu một.
:::
