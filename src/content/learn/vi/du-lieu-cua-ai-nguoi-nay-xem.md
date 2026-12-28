---
title: Dữ liệu của ai người nấy xem
goal: Chặn người đã đăng nhập đọc và sửa dữ liệu của người khác bằng cách đổi số trong đường dẫn.
minutes: 40
---

API đã bắt đăng nhập, và Minh có một tài khoản hợp lệ. Trong bài này bạn đóng vai Minh để thử đọc dữ liệu của Lan. Đặt dòng `@minh` ở đầu `requests.http`, cạnh `@lan`, hai request ở cuối. Đăng nhập bằng Minh rồi dán token vào:

```http file="requests.http"
@minh = dán-token-vào-đây

### Minh đăng nhập
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "minh@example.com", "password": "correct horse battery"}

### Minh đọc khoản chi số 1 của Lan
GET http://localhost:8080/api/expenses/1
Authorization: Bearer {{minh}}
```

Request thứ hai trả về:

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```

Đó là khoản chi của Lan. Minh chỉ cần đổi số cuối đường dẫn thành 2, 3, 4 là đọc được mọi khoản chi của Lan. Gửi `PUT` hay `DELETE` thì sửa và xoá được luôn.

## Phân biệt authentication, authorization và lỗ hổng IDOR

Token cho server biết người gọi là ai, việc này gọi là xác thực (authentication). Server còn phải kiểm tra người đó có được đọc hay sửa đúng khoản chi này không, gọi là phân quyền (authorization). Code của ta chưa có dòng nào làm việc thứ hai.

Lỗ hổng này phổ biến tới mức có tên riêng là IDOR (insecure direct object reference): người dùng đổi id trong request là lấy được dữ liệu không thuộc về mình. Để sửa, mỗi khoản chi phải ghi chủ là ai, và mỗi câu truy vấn phải lọc theo chủ.

## Thêm cột owner_id và lọc mọi truy vấn theo chủ

Tạo `V4__add_owner.sql`:

```sql file="src/main/resources/db/migration/V4__add_owner.sql"
alter table category add column owner_id bigint references app_user (id);
alter table expense add column owner_id bigint references app_user (id);

-- Rows written before there were users go to the first user.
update category set owner_id = (select min(id) from app_user);
update expense set owner_id = (select min(id) from app_user);

alter table category alter column owner_id set not null;
alter table expense alter column owner_id set not null;

-- One person cannot have two categories with the same name. Two different people can.
alter table category add constraint category_owner_name_key unique (owner_id, name);

-- The list always asks for one owner, newest day first.
create index expense_owner_spent_on_idx on expense (owner_id, spent_on desc, id desc);
```

Các dòng cũ được gán cho người dùng đầu tiên. Nếu đã có khoản chi mà chưa có tài khoản nào thì file này chạy lỗi, nên hãy đăng ký tài khoản cho Lan trước.

Trong `Expense` và `Category`, thêm trường dưới đây, hàm `getOwner()`, và `AppUser owner` làm tham số đầu của constructor. `optional = false` nghĩa là lúc nào cũng phải có chủ:

```java
@ManyToOne(fetch = FetchType.LAZY, optional = false)
private AppUser owner;
```

Rồi thêm điều kiện về chủ vào `ExpenseRepository`, trong `search` và trong `findByIdAndOwnerId`, hàm dùng thay cho `findById`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
@EntityGraph(attributePaths = "category")
@Query("""
        select e from Expense e
        where e.owner.id = :ownerId
          and e.spentOn >= :from
          and e.spentOn < :to
          and (:categoryId is null or e.category.id = :categoryId)
        """)
Page<Expense> search(Long ownerId, LocalDate from, LocalDate to, Long categoryId, Pageable pageable);

@EntityGraph(attributePaths = "category")
Optional<Expense> findByIdAndOwnerId(Long id, Long ownerId);
```

`CategoryRepository` cũng lọc theo chủ:

```java file="src/main/java/com/example/expenses/category/CategoryRepository.java"
List<Category> findByOwnerIdOrderByName(Long ownerId);

Optional<Category> findByIdAndOwnerId(Long id, Long ownerId);

boolean existsByOwnerIdAndName(Long ownerId, String name);
```

Trong service, hàm nào cũng nhận thêm `ownerId`. Constructor của `ExpenseService` nhận thêm `AppUserRepository users`:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
public PageResponse<ExpenseResponse> list(Long ownerId, YearMonth month, Long categoryId, int page, int size) {
    // ...
    return PageResponse.from(
            expenses.search(ownerId, from, to, categoryId, pageRequest).map(ExpenseResponse::from));
}

public ExpenseResponse get(Long ownerId, Long id) {
    return ExpenseResponse.from(find(ownerId, id));
}

public ExpenseResponse create(Long ownerId, ExpenseRequest request) {
    rejectFutureDate(request.spentOn());
    Category category = findCategory(ownerId, request.categoryId());
    Expense expense = new Expense(
            users.getReferenceById(ownerId), category, request.spentOn(), request.note(), request.amount());
    return ExpenseResponse.from(expenses.save(expense));
}

// No save() here: inside a transaction, JPA notices the changed fields and writes them when it commits.
@Transactional
public ExpenseResponse update(Long ownerId, Long id, ExpenseRequest request) {
    rejectFutureDate(request.spentOn());
    Expense expense = find(ownerId, id);
    Category category = findCategory(ownerId, request.categoryId());
    expense.update(category, request.spentOn(), request.note(), request.amount());
    return ExpenseResponse.from(expense);
}

public void delete(Long ownerId, Long id) {
    expenses.delete(find(ownerId, id));
}

// Always ask with the owner. Another person's expense looks exactly like one that does not exist.
private Expense find(Long ownerId, Long id) {
    return expenses.findByIdAndOwnerId(id, ownerId)
            .orElseThrow(() -> new NotFoundException("Expense " + id + " not found"));
}

private Category findCategory(Long ownerId, Long categoryId) {
    if (categoryId == null) {
        return null;
    }
    return categories.findByIdAndOwnerId(categoryId, ownerId)
            .orElseThrow(() -> new InvalidFieldException("categoryId", "is not one of your categories"));
}
```

`getReferenceById` trả về một proxy, tức là object đại diện chỉ mang id, và không chạy `SELECT`. Như vậy là đủ, vì ghi cột `owner_id` thì chỉ cần id.

Hàm `findCategory` cũng cần `ownerId`, dù ta đang làm với khoản chi. Nếu thiếu, Minh có thể tạo khoản chi của mình với `"categoryId": 1`, và tên nhóm của Lan hiện ra trong câu trả lời. Id nào có trong request cũng phải được kiểm tra chủ.

Constructor của `CategoryService` cũng nhận thêm `AppUserRepository users`:

```java file="src/main/java/com/example/expenses/category/CategoryService.java"
public List<CategoryResponse> list(Long ownerId) {
    return categories.findByOwnerIdOrderByName(ownerId).stream()
            .map(CategoryResponse::from)
            .toList();
}

public CategoryResponse create(Long ownerId, CategoryRequest request) {
    String name = request.name().strip();
    if (categories.existsByOwnerIdAndName(ownerId, name)) {
        throw new ConflictException("You already have a category named " + name);
    }
    Category category = categories.save(new Category(users.getReferenceById(ownerId), name));
    return CategoryResponse.from(category);
}

@Transactional
public MergeResponse merge(Long ownerId, Long sourceId, Long targetId) {
    // ...
    Category source = find(ownerId, sourceId);
    Category target = find(ownerId, targetId);
    // ...
}

private Category find(Long ownerId, Long id) {
    return categories.findByIdAndOwnerId(id, ownerId)
            .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
}
```

## Lấy id người dùng từ JWT và trả 404 khi sai chủ

Đừng nhận id người gọi qua tham số như `GET /api/expenses?ownerId=1`, vì ai cũng gõ được số 1. Chỉ lấy id đó từ token, vì token có chữ ký nên người dùng không sửa được. Tạo class này trong package `auth`:

```java file="src/main/java/com/example/expenses/auth/CurrentUser.java"
package com.example.expenses.auth;

// ...

public final class CurrentUser {

    private CurrentUser() {
    }

    /** The user id that TokenService put into the token. Spring Security has already checked the signature. */
    public static Long idOf(Jwt jwt) {
        return Long.valueOf(jwt.getSubject());
    }
}
```

Trong hai controller, hàm nào cũng nhận thêm `jwt` và truyền id người gọi cho service ở tham số đầu. `@AuthenticationPrincipal` bảo Spring lấy người đang gọi từ `SecurityContextHolder` và truyền vào tham số này. Ví dụ một hàm:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
@GetMapping("/{id}")
public ExpenseResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
    return expenseService.get(CurrentUser.idOf(jwt), id);
}
```

Câu truy vấn giờ dùng hai con số. Id khoản chi lấy từ đường dẫn, do người gọi viết. Id của chủ lấy từ token, Minh không đổi được:

```mermaid
flowchart LR
    A["Token của Minh"] -->|"sub = 2"| C["Service"]
    B["Đường dẫn: khoản số 1"] -->|"id = 1"| C
    C -->|"id = 1 và owner_id = 2"| D["PostgreSQL"]
    D -->|"0 dòng"| E["404"]
```

Câu SQL thật, bỏ bớt cột:

```text
select ... from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.id=? and e1_0.owner_id=?
```

Điều kiện về chủ nằm ngay trong câu SQL, nên database không trả dữ liệu của Lan về cho app.

Ta trả 404, không trả 403, vì 403 xác nhận khoản số 1 có tồn tại và thuộc về người khác. Với 404, Minh không biết được khoản đó của người khác hay không tồn tại.

Có người đổi id thành chuỗi dài ngẫu nhiên cho khó đoán. Nhưng id vẫn có thể lộ qua link được chia sẻ hay file log, nên dù làm thêm cách này, bạn vẫn phải kiểm tra chủ.

## Tự làm

1. Chạy lại app, gửi lại request của Minh. Lần này phải là 404:

```json
{"detail":"Expense 1 not found","status":404,"title":"Not Found"}
```

2. Gửi cùng request bằng `{{lan}}`: vẫn 200.
3. Kiểm tra cả sửa, xoá và tạo. Với token của Minh, gửi `PUT` và `DELETE` vào `/api/expenses/1`, rồi `POST` một khoản có `"categoryId": 1`. Kết quả phải là 404, 404 và 400.
4. Xem lại khoản số 1 bằng `{{lan}}`: nội dung phải y như cũ.

Bằng `curl`: `curl -i -H "Authorization: Bearer TOKEN_CUA_MINH" http://localhost:8080/api/expenses/1`.

## Tự kiểm tra

::::deep[Đọc khoản chi bằng `findById`, rồi `if` so chủ trong Java. Có đúng không?]
Đúng nếu lần nào cũng nhớ viết `if`. Đưa `ownerId` vào hàm tìm thì khó quên hơn, vì thiếu tham số đó thì code không biên dịch.
::::

::::deep[Trang web chỉ hiện khoản chi của chính người dùng. Vì sao vẫn phải chặn ở server?]
Người dùng có thể tự viết request và gửi thẳng tới API, không qua trang web của bạn.
::::

::::deep[Minh gửi `PUT` kèm `"ownerId": 2` trong JSON để chiếm khoản chi. Vì sao không được?]
`ExpenseRequest` không có trường `ownerId`, nên giá trị đó bị bỏ qua. DTO chỉ nhận những gì bạn cho phép.
::::

## Khi phỏng vấn hỏi

:::interview[401 và 403 khác nhau thế nào? Bạn chặn người dùng đọc dữ liệu của nhau ra sao?]{level=junior}
**401 là server chưa biết người gọi là ai, 403 là đã biết nhưng người đó không có quyền. Em chặn bằng cách đưa id người dùng, lấy từ token, vào chính câu truy vấn.**

Không có dòng nào khớp thì em trả 404, để không lộ rằng dòng đó tồn tại. Em thử bằng tài khoản thứ hai với cả đọc, sửa và xoá.
:::
