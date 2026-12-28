---
title: Log và tìm lỗi
goal: Đọc log để tìm ra vì sao app không khởi động hay trả 500, và biết điều gì không được ghi vào log.
minutes: 35
---

Lan nhắn: "Tối qua lúc chín giờ mười lăm, bấm lưu khoản chi thì nó lỗi". Màn hình của Lan chỉ có câu "Something went wrong on our side". Sáng nay bạn thử lại thì chạy bình thường, mà trên server cũng không có IntelliJ để dừng từng dòng.

Thứ còn lại từ tối qua là những gì app đã tự ghi ra, gọi là log.

## Đọc một dòng log

Bạn đã viết một dòng log ở `CategoryService`:

```java
log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
```

Mỗi `{}` nhận một giá trị, theo thứ tự. Gộp hai nhóm rồi nhìn xuống màn hình đang chạy app:

```text
2026-12-27T21:46:12.295+07:00  INFO 11647 --- [expenses] [nio-8080-exec-4] c.e.expenses.category.CategoryService    : Merged category 1 into 2, moved 1 expenses
```

Từ trái sang là thời điểm, mức nghiêm trọng, số của tiến trình, tên app, thread đang chạy request, class ghi dòng này (tên package viết tắt), rồi nội dung. Chuyện của Lan thì tìm quanh 21:15. Nhiều request chạy cùng lúc thì các dòng xen vào nhau, và tên thread giúp bạn gỡ ra.

Spring Boot in log ra màn hình, không tự ghi file, đóng cửa sổ là mất. Trên server, Docker giữ phần chữ này lại và `docker compose logs` đọc ra.

## App không bật lên nữa

Tắt app, chạy `docker compose stop` để tắt database, rồi bật app lại. Bỏ các dòng `at` đi, màn hình còn:

```text
Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' ...
Caused by: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'flywayInitializer' ...
Caused by: org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException: Unable to obtain connection from database: ...
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.
Caused by: java.net.ConnectException: Connection refused (connect failed)
```

Nguyên nhân thật nằm dưới cùng. Driver không nối được nên ném `PSQLException`. Flyway bọc nó trong lỗi của mình rồi ném tiếp, Spring lại bọc thêm. Java in lớp ngoài cùng trước, mỗi `Caused by` là bóc đi một lớp.

Vì vậy hãy đọc theo thứ tự này:

1. Tìm khung `APPLICATION FAILED TO START`. Có nó thì Spring đã viết sẵn lý do ở phần `Description`.
2. Không có thì kéo xuống `Caused by` cuối cùng, rồi đọc ngược lên một, hai cái. Ở đây là không nối được tới `localhost:5432`.
3. Lỗi trong code của bạn thì tìm dòng `at com.example.expenses...` đầu tiên và mở file đó ra.

Chạy `docker compose start` rồi bật lại app.

Đọc được vậy là nhờ code ghi đủ. `log.error("Lỗi: " + e.getMessage())` để lại đúng một câu, không biết hỏng ở dòng nào. Hãy đưa cả exception vào cuối, không cần `{}`:

```java
log.error("Unexpected error", e);
```

## Hỏi kỹ một chỗ thôi

Dòng log lúc nãy có chữ `INFO`. Đó là mức (level). `ERROR` là hỏng và cần người xem, như một lỗi 500 không lường trước. `WARN` là lạ nhưng app tự xử lý được, như khi database từ chối một thay đổi. `INFO` là việc đáng nhớ đã xảy ra. `DEBUG` là chi tiết để tìm lỗi, `TRACE` còn chi tiết hơn. Mặc định Spring Boot in từ `INFO` trở lên.

Muốn xem SQL mà bật `DEBUG` cho tất cả thì bạn chìm trong chữ. Logback, thư viện ghi log, cho đặt mức theo từng nơi. Mỗi logger mang tên đầy đủ của class. Chưa ai đặt mức cho nó thì Logback hỏi package cha, rồi cha của cha, tới `root`:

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

Có hai dòng `DEBUG`, chỉ dòng của Hibernate được in. Trong `application.properties`, dòng `logging.level.org.hibernate.SQL=debug` làm đúng việc đó.

## Mật khẩu trong nhật ký

Log được giữ lâu và nhiều người đọc. In cả request đăng nhập là mật khẩu nằm luôn ở đó:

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

Viết lại `toString` chỉ chặn được việc in cả object. Ai viết `request.password()` vào log thì vẫn lộ. Header `Authorization` cũng không được ghi, vì ai có token thì dùng được tài khoản đó tới khi token hết hạn. Trước khi dán log cho AI hỏi, xoá mật khẩu, token, email trong đó.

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

4. Dòng `at` đầu tiên là nơi máy vấp, dòng thứ hai là nơi đã đưa `null` vào. Bấm vào tên file để mở đúng dòng. Trả code về và gửi lại: 200.

## Tự kiểm tra

::::deep[Vì sao không bật `DEBUG` cho mọi thứ trên server?]
Dòng cần tìm chìm giữa hàng trăm dòng khác, ổ đĩa đầy nhanh, và log chi tiết dễ lộ dữ liệu của người dùng.
::::

::::deep[Trả 404 vì không có khoản chi số 99 thì có nên ghi `ERROR` không?]
Không. App làm đúng việc của nó. Ghi `ERROR` cho chuyện bình thường thì tới lúc hỏng thật không ai để ý nữa.
::::

::::deep[Log có `Caused by`, nhưng không có dòng nào của `com.example`. Nghĩ tới đâu trước?]
Tới môi trường và cấu hình: database tắt, sai mật khẩu, thiếu biến môi trường. Thường là lỗi xảy ra trước khi code của bạn được gọi.
::::

## Khi phỏng vấn hỏi

:::interview[App không khởi động được. Bạn làm gì đầu tiên?]{level=junior}
**Em đọc log từ khung `APPLICATION FAILED TO START`. Không có thì em tìm `Caused by` cuối cùng, vì đó là nguyên nhân gốc.**

Các lớp phía trên chỉ là Spring và thư viện bọc lại lỗi đó. Sau đó em xem thay đổi gần nhất: cấu hình, biến môi trường, database có đang chạy không.
:::
