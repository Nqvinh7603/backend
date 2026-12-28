---
title: JPA, entity và repository
goal: Để Hibernate viết SQL thay bạn, và biết chính xác nó gửi câu nào.
minutes: 35
---

Nhìn lại `ExpenseRepository`: bốn hàm, mỗi hàm một câu SQL viết tay. Thêm một cột `place` là phải sửa ba câu. Sắp tới có bảng nhóm chi, rồi bảng người dùng, và bạn sẽ gõ lại gần như y hệt từng ấy câu cho mỗi bảng.

Những câu đó đoán được từ chính class `Expense`: tên bảng là tên class, tên cột là tên trường. Có thư viện làm việc đoán này, tên là Hibernate.

## Expense trở thành entity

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

`validate` bảo Hibernate lúc khởi động so class với bảng, lệch thì dừng. Đừng dùng `create` với dữ liệu thật, nó xoá bảng rồi tạo lại. `open-in-view=false` nghĩa là xong việc với database ở service là thôi, bài Quan hệ và N+1 cho thấy vì sao. Dòng cuối in mọi câu SQL ra log, cứ để đó trong lúc học.

Giờ sửa `Expense`. Nó không còn là record được, vì Hibernate tạo object rỗng trước rồi mới điền từng trường, còn trường của record thì không điền sau được. Khi IntelliJ gợi ý `import`, chọn tên bắt đầu bằng `jakarta.persistence`:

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

Class được ghép với một bảng như thế này gọi là entity, và việc ghép object với bảng gọi là ORM (object-relational mapping). `@Entity` ghép class với bảng `expense`, trường `spentOn` với cột `spent_on`. `@Id` đánh dấu khoá chính. `@GeneratedValue` với `IDENTITY` là để database tự sinh `id`, rồi Hibernate chép số đó về object.

Sau này thêm trường vào class thì nhớ thêm file migration. Quên thì app dừng ngay lúc khởi động nhờ `validate`. Ví dụ khi bảng thiếu cột `note`:

```text
Schema validation: missing column [note] in table [expense]
```

## Repository không còn dòng SQL nào

Xoá hết nội dung class `ExpenseRepository`, thay bằng một interface. `<Expense, Long>` là kiểu của entity và kiểu của khoá chính:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

/** Only an interface: Spring Data writes the class. save, findById and deleteById come from JpaRepository. */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // The method name is the query: where amount >= ? order by spent_on desc, id desc
    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);
}
```

`save`, `findById`, `deleteById` có sẵn trong `JpaRepository`. Hàm còn lại thì chính cái tên dài ngoằng đó là câu truy vấn. Trong `ExpenseService`, sửa ba hàm:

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

Trước đây `list` kéo cả bảng về rồi lọc bằng Java. Giờ PostgreSQL lọc, chỉ dòng nào cần mới đi qua mạng.

## Hibernate gửi câu gì

SQL thật trong log, đặt dưới lời gọi sinh ra nó:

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

`e1_0` là tên tắt Hibernate đặt cho bảng, `?` là chỗ trống có giá trị gửi riêng. Hai lần `save` ra hai việc khác nhau. Object chưa có `id` thì `save` thêm dòng mới, đã có `id` thì nó tìm dòng đó rồi sửa. Nhớ chi tiết này, đầu bài sau nó sẽ gây chuyện.

## Ai viết ruột cho interface

Bạn chỉ khai một interface mà vẫn gọi được, vì lúc khởi động Spring Data tạo một object làm theo nó. Mọi lời gọi rơi vào một hàm chung, và hàm này nhìn tên hàm được gọi để biết phải làm gì. Java có sẵn công cụ cho việc đó, tên là `Proxy`. Bản thu nhỏ:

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

`newProxyInstance` nhận bộ nạp class của Java, các interface cần làm theo, và hàm chung, ở đây là một lambda. Lambda nhận object, hàm được gọi và các giá trị truyền vào. `Class<?>` là "class kiểu gì cũng được".

Spring Data làm kỹ hơn bản này. Nó đọc các tên hàm ngay lúc khởi động và so với trường của entity, nên gõ sai thành `findByAmout…` vẫn biên dịch được nhưng app không chạy:

```text
No property 'amout' found for type 'Expense'; Did you mean 'amount'
```

Còn ba cái tên hay bị gọi lẫn: JPA là bản quy ước của Java, gồm các annotation như `@Entity`. Hibernate làm theo quy ước đó và sinh SQL. Spring Data JPA đứng trên cùng, viết sẵn repository.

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
Lọc bằng Java thì cả bảng phải đi qua mạng và nằm trong bộ nhớ. Bảng có một triệu dòng mà chỉ cần mười thì phí gần hết.
::::

::::deep[Đã có Hibernate, vì sao vẫn cần biết SQL?]
Hibernate chỉ gõ thay bạn, PostgreSQL vẫn chạy SQL. Chậm hay sai thì bạn phải đọc được câu trong log mới biết vì sao.
::::

## Khi phỏng vấn hỏi

:::interview[JPA, Hibernate và Spring Data JPA khác nhau thế nào?]{level=junior}
**JPA là bản quy ước, Hibernate là thư viện làm theo quy ước đó, Spring Data JPA là lớp tiện dụng ở trên.**

Bạn đánh dấu entity bằng annotation của JPA. Hibernate đọc chúng, sinh SQL và gửi qua JDBC. Spring Data JPA tạo repository từ interface, nên bạn không phải viết các hàm như `save` hay `findById`.
:::
