---
title: Log và tìm lỗi
goal: Đọc log để tìm ra vì sao app không khởi động hay trả 500, và biết điều gì không được ghi vào log.
minutes: 35
---

Lan nhắn: "Tối qua lúc chín giờ mười lăm, bấm lưu khoản chi thì nó lỗi". Sáng nay bạn thử lại thì chạy bình thường. Muốn biết lỗi tối qua là gì, bạn đọc log: những dòng chữ app tự ghi ra trong lúc chạy.

## Đọc một dòng log của Spring Boot

**Mỗi dòng log cho biết lúc nào, mức nào, class nào ghi và chuyện gì đã xảy ra.**

Trong dòng log bạn đã viết ở `CategoryService`, mỗi `{}` nhận một giá trị, theo thứ tự:

```java
log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
```

Gộp hai nhóm rồi nhìn xuống màn hình đang chạy app:

```text
2026-12-27T21:46:12.295+07:00  INFO 11647 --- [expenses] [nio-8080-exec-4] c.e.expenses.category.CategoryService    : Merged category 1 into 2, moved 1 expenses
```

Từ trái sang: thời điểm, mức nghiêm trọng, số của tiến trình (chương trình đang chạy), tên app, thread (luồng) chạy request, class ghi dòng này, nội dung. Lỗi của Lan thì tìm quanh 21:15. Khi nhiều request ghi log xen nhau, tên thread giúp bạn phân biệt.

Mặc định Spring Boot chỉ in log ra màn hình, đóng cửa sổ là mất. Trên server, Docker lưu lại log và bạn xem bằng `docker compose logs`.

## Đọc Caused by khi app Spring Boot không khởi động

**Nguyên nhân gốc nằm ở dòng `Caused by` cuối cùng.**

Tắt app, tắt database bằng `docker compose stop`, rồi bật app lại. App báo lỗi và dừng. Log, đã bỏ các dòng `at`:

```text
Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' ...
Caused by: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'flywayInitializer' ...
Caused by: org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException: Unable to obtain connection from database: ...
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.
Caused by: java.net.ConnectException: Connection refused (connect failed)
```

Driver, thư viện nối Java với PostgreSQL, ném `PSQLException`. Flyway bọc lỗi đó trong exception của mình rồi ném tiếp, Spring cũng vậy. Java in exception ngoài cùng trước, `Caused by` là nguyên nhân của exception ngay trên.

1. Tìm khung `APPLICATION FAILED TO START`. Nếu có, lý do nằm ở phần `Description`.
2. Nếu không có, tìm `Caused by` cuối cùng, rồi đọc ngược lên một, hai dòng. Ở đây app không kết nối được tới database ở `localhost:5432`.
3. Nếu lỗi nằm trong code của bạn, mở file ở dòng `at com.example.expenses...` đầu tiên.

Xem xong, chạy `docker compose start` rồi bật lại app.

Khi tự ghi lỗi, hãy truyền cả exception làm tham số cuối, không cần `{}`. Chỉ ghi `e.getMessage()` thì không biết lỗi ở dòng nào:

```java
log.error("Unexpected error", e);
```

## Đặt mức log cho từng package với logging.level

**Đặt mức log riêng cho package cần xem, đừng bật `DEBUG` cho cả app vì log sẽ quá dài.**

| Mức | Dùng cho |
| --- | --- |
| `ERROR` | Lỗi cần có người xem, như lỗi 500 không lường trước |
| `WARN` | Chuyện bất thường app vẫn xử lý được |
| `INFO` | Việc bình thường đáng ghi lại |
| `DEBUG`, `TRACE` | Chi tiết để tìm lỗi, `TRACE` chi tiết hơn |

Mặc định Spring Boot in từ `INFO` trở lên. Logger là đối tượng ghi log, thường mang tên đầy đủ của class. Logger chưa có mức riêng thì lấy mức của package chứa nó, rồi package cao hơn, cuối cùng là mức chung `root`:

```java run
import java.util.List;
import java.util.Map;

public class Main {
    static final List<String> ORDER = List.of("TRACE", "DEBUG", "INFO", "WARN", "ERROR");
    static final Map<String, String> LEVELS = Map.of("root", "INFO", "org.hibernate", "DEBUG");

    static String levelOf(String logger) {
        String name = logger;
        while (!LEVELS.containsKey(name)) {
            int dot = name.lastIndexOf('.');
            name = dot < 0 ? "root" : name.substring(0, dot);
        }
        return LEVELS.get(name);
    }

    static void log(String logger, String level, String message) {
        if (ORDER.indexOf(level) >= ORDER.indexOf(levelOf(logger))) {
            IO.println(level + " " + logger + ": " + message);
        }
    }

    public static void main(String[] args) {
        log("com.example.expenses.CategoryService", "INFO", "gộp nhóm 1 vào 2");
        log("com.example.expenses.CategoryService", "DEBUG", "đang tìm nhóm 1");
        log("org.hibernate.SQL", "DEBUG", "select ... from category");
    }
}
```

```output
INFO com.example.expenses.CategoryService: gộp nhóm 1 vào 2
DEBUG org.hibernate.SQL: select ... from category
```

Trong hai dòng `DEBUG`, chỉ dòng của Hibernate được in. Trong app thật, thêm `logging.level.org.hibernate.SQL=debug` vào `application.properties` để xem SQL.

## Không ghi mật khẩu và token vào log

**Log được giữ lâu và nhiều người đọc, nên đừng ghi mật khẩu và token vào đó.**

In cả request đăng nhập thì mật khẩu nằm trong log:

```java run
public class Main {
    record Unsafe(String email, String password) {
    }

    record Safe(String email, String password) {
        @Override
        public String toString() {
            return "Safe[email=" + email + "]";
        }
    }

    public static void main(String[] args) {
        IO.println("Đăng nhập: " + new Unsafe("lan@example.com", "correct horse battery"));
        IO.println("Đăng nhập: " + new Safe("lan@example.com", "correct horse battery"));
    }
}
```

```output
Đăng nhập: Unsafe[email=lan@example.com, password=correct horse battery]
Đăng nhập: Safe[email=lan@example.com]
```

- Viết lại `toString` chỉ có tác dụng khi in cả object. Ghi thẳng `request.password()` thì vẫn lộ.
- Đừng ghi header `Authorization`. Ai có token trong đó thì dùng được tài khoản tới khi token hết hạn.
- Trước khi dán log cho AI hỏi, hãy xoá mật khẩu, token, email.

## Tự làm

Gây một lỗi 500 rồi tìm ra nó chỉ bằng log.

1. Ghi một khoản chi không có nhóm và nhớ `id` của nó.
2. Trong `ExpenseResponse.from`, đổi `category == null ? null : CategoryResponse.from(category)` thành `CategoryResponse.from(category)`. Chạy lại app, rồi xem khoản chi đó bằng `GET /api/expenses/` kèm `id`. Client nhận 500 và không biết vì sao.
3. Trong log, tìm `Unexpected error`. Bạn đã đúng khi thấy:

```text
java.lang.NullPointerException: Cannot invoke "com.example.expenses.category.Category.getId()" because "category" is null
	at com.example.expenses.category.CategoryResponse.from(CategoryResponse.java:6) ~[classes/:na]
	at com.example.expenses.expense.ExpenseResponse.from(ExpenseResponse.java:17) ~[classes/:na]
```

4. Dòng `at` đầu tiên là nơi xảy ra lỗi, dòng thứ hai là nơi gọi hàm đó và truyền `null` vào. Bấm vào tên file để mở đúng dòng. Sửa code về như cũ, chạy lại app và gửi lại: 200.

## Tự kiểm tra

::::deep[Vì sao không bật `DEBUG` cho mọi thứ trên server?]
Dòng cần tìm bị lẫn giữa rất nhiều dòng khác, ổ đĩa đầy nhanh, và log chi tiết dễ lộ dữ liệu của người dùng.
::::

::::deep[Trả 404 vì không có khoản chi số 99 thì có nên ghi `ERROR` không?]
Không. App đã xử lý đúng. Nếu ghi `ERROR` cho cả chuyện bình thường, khi có lỗi thật sẽ không ai để ý nữa.
::::

::::deep[Log có `Caused by`, nhưng không có dòng nào của `com.example`. Nghĩ tới đâu trước?]
Kiểm tra môi trường và cấu hình trước: database tắt, sai mật khẩu, thiếu biến môi trường. Thường là lỗi xảy ra trước khi code của bạn được gọi.
::::

## Khi phỏng vấn hỏi

:::interview[App không khởi động được. Bạn làm gì đầu tiên?]{level=junior}
**Em đọc log từ khung `APPLICATION FAILED TO START`. Không có thì em tìm `Caused by` cuối cùng, vì đó là nguyên nhân gốc.**

Các lớp phía trên chỉ là Spring và thư viện bọc lại lỗi đó. Sau đó em xem thay đổi gần nhất: cấu hình, biến môi trường, database có đang chạy không.
:::
