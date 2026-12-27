---
title: Dữ liệu của ai người nấy xem
goal: Chặn người đã đăng nhập đọc và sửa dữ liệu của người khác bằng cách đổi số trong đường dẫn.
minutes: 40
---

API đã bắt đăng nhập. Minh có tài khoản hợp lệ, có token hợp lệ. Minh đổi số cuối của đường dẫn và đọc được từng khoản chi của Lan. Trước khi sửa, hãy tự tay làm việc đó.

## Nói dễ hiểu

Có hai câu hỏi khác nhau:

- **Xác thực** (authentication): bạn là ai? Token trả lời câu này.
- **Phân quyền** (authorization): bạn có được đụng vào **thứ này** không? Chưa ai trả lời câu này.

Giống khách sạn: có thẻ thì vào được toà nhà, nhưng thẻ phòng 201 không được mở phòng 202. Lỗ hổng thiếu câu hỏi thứ hai có tên là **IDOR** (insecure direct object reference).

## Viết thử

**1. Tấn công trước.** Đặt dòng `@minh` ở **đầu** `requests.http`, cạnh `@lan`, hai request ở cuối. Đăng nhập bằng Minh rồi dán token vào:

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

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```

Mã 200. Với `PUT` và `DELETE`, Minh còn sửa và xoá được.

**2. Ghi chủ vào từng dòng.** Tạo `V4__add_owner.sql`:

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

Đã có khoản chi mà chưa có tài khoản nào thì file này lỗi, vì không biết giao dòng cũ cho ai. Hãy đăng ký Lan trước.

Trong `Expense` và `Category`, thêm trường này, hàm `getOwner()`, và `AppUser owner` làm tham số đầu của constructor. `optional = false` nghĩa là lúc nào cũng phải có chủ:

```java
@ManyToOne(fetch = FetchType.LAZY, optional = false)
private AppUser owner;
```

**3. Lấy id người gọi từ token.** Trong package `auth`:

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

**4. Đưa chủ vào câu hỏi gửi database.** `ExpenseRepository`: thêm điều kiện vào `search`, và thay `findById`:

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

`CategoryRepository` cũng vậy:

```java file="src/main/java/com/example/expenses/category/CategoryRepository.java"
List<Category> findByOwnerIdOrderByName(Long ownerId);

Optional<Category> findByIdAndOwnerId(Long id, Long ownerId);

boolean existsByOwnerIdAndName(Long ownerId, String name);
```

**5. Service nhận `ownerId` ở mọi hàm.** `ExpenseService` nhận thêm `AppUserRepository users`:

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

`getReferenceById` tạo một proxy chỉ mang id, không chạy `SELECT`: ghi cột `owner_id` thì chỉ cần id.

`CategoryService` cũng nhận thêm `AppUserRepository users`:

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

**6. Hai controller** thêm `jwt` vào mọi hàm và truyền id người gọi xuống trước tiên. Ví dụ:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
@GetMapping("/{id}")
public ExpenseResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
    return expenseService.get(CurrentUser.idOf(jwt), id);
}
```

`@AuthenticationPrincipal`: trước khi gọi hàm, Spring lấy người đang gọi từ `SecurityContextHolder` và đưa vào đây.

## Bên trong máy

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

Hai con số tới từ hai nguồn. `id` do người gọi viết, muốn ghi gì cũng được. `owner_id` nằm trong token có chữ ký, Minh không đổi được. Điều kiện nằm ngay trong câu SQL, nên dữ liệu của Lan không rời khỏi database.

Vì sao 404 mà không phải 403? Trả 403 là xác nhận "có khoản số 1, nhưng của người khác". Trả 404 thì Minh không phân biệt được với một khoản không tồn tại.

## Chỗ hay sai

**Nhận `ownerId` từ request.** `GET /api/expenses?ownerId=1` thì ai cũng ghi được số 1. Id của người gọi chỉ được lấy từ token.

**Quên dữ liệu đi kèm.** Minh tạo khoản chi của chính mình nhưng ghi `"categoryId": 1` là nhóm của Lan. Không kiểm tra thì tên nhóm của Lan hiện ra. Mọi id trong request đều phải kiểm tra, vì vậy `findCategory` cũng cần `ownerId`.

**Dùng id khó đoán thay cho kiểm tra.** Id dài và ngẫu nhiên khó dò hơn, nhưng nó vẫn lộ qua link được chia sẻ hay log. Có id không có nghĩa là có quyền.

## Tự làm

1. Chạy lại app, gửi lại request của Minh. Lần này phải là 404:

```json
{"detail":"Expense 1 not found","status":404,"title":"Not Found"}
```

2. Gửi cùng request bằng `{{lan}}`: vẫn 200.
3. Đây là phần chứng minh. Với token của Minh, gửi `PUT` và `DELETE` vào `/api/expenses/1`, rồi `POST` một khoản có `"categoryId": 1`. Kết quả phải là 404, 404 và 400.
4. Xem lại khoản số 1 bằng `{{lan}}`: không đổi chữ nào.

Bằng `curl`: `curl -i -H "Authorization: Bearer TOKEN_CUA_MINH" http://localhost:8080/api/expenses/1`.

## Tự kiểm tra

::::deep[Đọc khoản chi bằng `findById`, rồi `if` so chủ trong Java. Có đúng không?]
Đúng nếu lần nào cũng nhớ viết `if`. Đưa `ownerId` vào hàm tìm thì khó quên hơn: thiếu nó là không gọi được hàm.
::::

::::deep[Trang web chỉ hiện khoản chi của chính người dùng. Vì sao vẫn phải chặn ở server?]
Không ai bắt buộc phải dùng trang web của bạn. Request viết tay tới thẳng API.
::::

::::deep[Minh gửi `PUT` kèm `"ownerId": 2` trong JSON để chiếm khoản chi. Vì sao không được?]
`ExpenseRequest` không có trường `ownerId`, nên giá trị đó bị bỏ qua. DTO chỉ nhận những gì bạn cho phép.
::::

## Khi phỏng vấn hỏi

:::interview[401 và 403 khác nhau thế nào? Bạn chặn người dùng đọc dữ liệu của nhau ra sao?]{level=junior}
**401 là chưa biết bạn là ai, 403 là biết rồi nhưng không cho. Em chặn bằng cách đưa id người dùng, lấy từ token, vào chính câu truy vấn.**

Không có dòng nào khớp thì em trả 404, để không lộ rằng dòng đó tồn tại. Em thử bằng tài khoản thứ hai với cả đọc, sửa và xoá.
:::
