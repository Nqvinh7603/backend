---
title: JPA, entity và repository
goal: Để Hibernate viết SQL thay bạn, và biết chính xác nó gửi câu nào.
minutes: 35
---

`ExpenseRepository` có bốn hàm SQL viết tay, thêm một cột `place` là phải sửa ba câu. Những câu đó suy ra được từ class `Expense`, nên thư viện Hibernate đọc class rồi sinh ra SQL.

## Biến class Expense thành entity bằng @Entity

**Entity là class được ghép với một bảng. Thêm trường vào class thì phải thêm file migration để tạo cột.**

Trong `pom.xml`, đổi `spring-boot-starter-jdbc` thành thư viện dưới đây (nó đã gồm phần JDBC) rồi bấm Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
```

Thêm vào `application.properties`:

```properties file="src/main/resources/application.properties"
# Flyway creates and changes the tables. Hibernate only checks that the entities match them.
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
logging.level.org.hibernate.SQL=debug
```

| Dòng | Tác dụng |
| --- | --- |
| `validate` | So class với bảng lúc khởi động, không khớp thì app dừng. Đừng dùng `create` với dữ liệu thật, nó xoá bảng rồi tạo lại |
| `open-in-view=false` | Đọc database phải xong trong service, bài Quan hệ và N+1 giải thích vì sao |
| `SQL=debug` | In mọi câu SQL ra log |

Đổi `Expense` từ record sang class thường, vì Hibernate tạo object rỗng trước rồi mới điền từng trường, mà trường của record thì không gán lại được. Với `import`, chọn tên bắt đầu bằng `jakarta.persistence`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
package com.example.expenses.expense;

// ...

@Entity
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate spentOn;

    private String note;

    // in dong, which has no smaller unit, so a whole number is exact
    private long amount;

    protected Expense() {
        // JPA needs a constructor without parameters
    }

    public Expense(LocalDate spentOn, String note, long amount) {
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public Long getId() {
        return id;
    }

    public LocalDate getSpentOn() {
        return spentOn;
    }

    public String getNote() {
        return note;
    }

    public long getAmount() {
        return amount;
    }
}
```

| Annotation | Việc |
| --- | --- |
| `@Entity` | Ghép class với bảng `expense`, trường `spentOn` với cột `spent_on` |
| `@Id` | Đánh dấu khoá chính |
| `@GeneratedValue`, `IDENTITY` | Database tự sinh `id`, Hibernate chép số đó về object |

Ghép object với bảng như vậy gọi là ORM (object-relational mapping). Nếu bảng thiếu cột `note`, `validate` làm app dừng lúc khởi động:

```text
Schema validation: missing column [note] in table [expense]
```

## Tạo repository bằng JpaRepository, không viết SQL

**Bạn chỉ khai một interface. Hàm cơ bản có sẵn trong `JpaRepository`, hàm khác thì Spring Data đọc tên hàm để tạo câu truy vấn.**

Thay class `ExpenseRepository` bằng interface này. `<Expense, Long>` là kiểu của entity và kiểu của khoá chính:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

/** Only an interface: Spring Data writes the class. save, findById and deleteById come from JpaRepository. */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // The method name is the query: where amount >= ? order by spent_on desc, id desc
    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);
}
```

`save`, `findById`, `deleteById` có sẵn. Tên hàm dài được đọc thành: lọc `amount >= ?`, rồi sắp xếp theo `spentOn` và `id`, đều giảm dần. Trong `ExpenseService`, sửa ba hàm:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    public List<Expense> list(long minAmount) {
        return expenses.findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(minAmount);
    }

    public Expense get(Long id) {
        return expenses.findById(id).orElse(null);
    }

    public Expense create(Expense expense) {
        if (expense.getSpentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        return expenses.save(expense);
    }
```

Trước đây `list` lấy cả bảng về rồi lọc bằng Java. Giờ PostgreSQL lọc và chỉ gửi về những dòng cần dùng.

## Xem câu SQL do Hibernate sinh ra trong log

**`save` thêm dòng mới khi object chưa có `id`. Object đã có `id` thì `save` tìm dòng đó rồi sửa.**

Đây là SQL thật lấy từ log, dưới lời gọi hàm sinh ra nó:

```text
save(expense), id == null
    insert into expense (amount,note,spent_on) values (?,?,?)

findById(1)
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.id=?

findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(20000)
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0
    where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc

deleteById(2)
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.id=?
    delete from expense where id=?

save(expense), id == 1
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.id=?
    update expense set amount=?,note=?,spent_on=? where id=?
```

`e1_0` là tên tắt Hibernate đặt cho bảng, `?` là chỗ dành cho giá trị được gửi riêng. Hãy nhớ cách `save` hoạt động, nó gây ra một lỗi ở đầu bài sau.

## Spring Data tạo object cho repository bằng Proxy

**Lúc khởi động, Spring Data tạo một object thực hiện interface của bạn, và chuyển mọi lời gọi tới một hàm chung.**

Hàm chung dựa vào tên hàm được gọi để biết phải làm gì. Java có sẵn công cụ cho việc đó, tên là `Proxy`:

```java run
import java.lang.reflect.Proxy;

interface MiniRepository {
    String findByAmount(Object value);
    String findByNote(Object value);
}

public class Main {
    public static void main(String[] args) {
        MiniRepository repository = (MiniRepository) Proxy.newProxyInstance(
                MiniRepository.class.getClassLoader(),
                new Class<?>[] {MiniRepository.class},
                (self, method, values) -> {
                    String column = method.getName().substring("findBy".length()).toLowerCase();
                    return "where " + column + " = ?   giá trị: " + values[0];
                });
        System.out.println(repository.findByAmount(45000));
        System.out.println(repository.findByNote("Pho bo"));
    }
}
```

```output
where amount = ?   giá trị: 45000
where note = ?   giá trị: Pho bo
```

`newProxyInstance` nhận bộ nạp class của Java, các interface cần thực hiện, và hàm chung. Hàm chung ở đây là một lambda, nhận object, hàm được gọi và các giá trị truyền vào. `Class<?>` là class thuộc kiểu nào cũng được.

Spring Data còn so tên hàm với các trường của entity lúc khởi động. Gõ sai thành `findByAmout…` thì code vẫn biên dịch được nhưng app không khởi động:

```text
No property 'amout' found for type 'Expense'; Did you mean 'amount'
```

| Tên hay bị nhầm | Là gì |
| --- | --- |
| JPA | Bản đặc tả (specification) của Java, quy định các annotation như `@Entity` |
| Hibernate | Thư viện làm theo đặc tả đó và sinh SQL |
| Spring Data JPA | Dùng Hibernate ở bên dưới, tạo sẵn repository |

## Tự làm

1. Bật database, chạy app, gửi lần lượt:

```http file="requests.http"
### Khoản thứ nhất
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### Khoản thứ hai
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}

### Từ 20.000 đồng trở lên
GET http://localhost:8080/api/expenses?minAmount=20000
```

2. Request cuối gửi bằng curl cũng được:

```bash
curl "http://localhost:8080/api/expenses?minAmount=20000"
```

3. Sau mỗi request, tìm dòng `org.hibernate.SQL` trong log và so với danh sách ở trên.

Bạn đã đúng khi log có hai câu `insert`, một câu `select`, và request cuối trả về:

```json
[{"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"id":1}]
```

`id` giờ đứng cuối. Thứ tự các trường trong JSON không mang ý nghĩa gì.

## Tự kiểm tra

::::deep[Vì sao entity cần một constructor không tham số?]
Hibernate tạo object rỗng trước rồi điền giá trị từng cột. Thiếu constructor đó, đọc dữ liệu lên sẽ gặp lỗi `No default constructor for entity`.
::::

::::deep[Vì sao lọc `minAmount` trong SQL tốt hơn lọc bằng Java?]
Lọc bằng Java thì cả bảng phải đi qua mạng và nằm trong bộ nhớ. Bảng có một triệu dòng mà chỉ cần mười thì gần như tất cả được gửi đi vô ích.
::::

::::deep[Đã có Hibernate, vì sao vẫn cần biết SQL?]
Hibernate chỉ viết SQL thay bạn, còn PostgreSQL vẫn chạy SQL. Khi truy vấn chậm hoặc sai, bạn phải đọc được câu SQL trong log mới tìm ra nguyên nhân.
::::

## Khi phỏng vấn hỏi

:::interview[JPA, Hibernate và Spring Data JPA khác nhau thế nào?]{level=junior}
**JPA là bản đặc tả, Hibernate là thư viện làm theo đặc tả đó, Spring Data JPA là thư viện tạo sẵn repository dựa trên JPA.**

Bạn đánh dấu entity bằng annotation của JPA. Hibernate đọc chúng, sinh SQL và gửi qua JDBC. Spring Data JPA tạo repository từ interface, nên bạn không phải viết các hàm như `save` hay `findById`.
:::
