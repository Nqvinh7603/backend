---
title: Log và tìm lỗi
goal: Đọc log để tìm ra vì sao app không khởi động hay trả 500, và biết điều gì không được ghi vào log.
minutes: 35
---

Người dùng báo "lúc 9 giờ tối nó lỗi". Client chỉ nhận được câu "Something went wrong on our side", còn trên server thì không có IntelliJ để dừng từng dòng. Thứ để lần theo là những gì app đã tự ghi.

## Nói dễ hiểu

**Log** là nhật ký của app: lúc nào, ở class nào, chuyện gì. Mỗi dòng có một **mức** (level) nói nó nghiêm trọng tới đâu:

| Mức | Dùng khi | Trong dự án |
| --- | --- | --- |
| `ERROR` | Hỏng, cần người xem | Lỗi 500 không lường trước |
| `WARN` | Lạ, nhưng app tự xử lý được | Database từ chối một thay đổi |
| `INFO` | Việc đáng nhớ đã xảy ra | Gộp nhóm, đăng ký tài khoản |
| `DEBUG` | Chi tiết để tìm lỗi | Từng câu SQL |
| `TRACE` | Chi tiết hơn nữa | Chưa dùng |

Mặc định, Spring Boot in từ `INFO` trở lên.

## Viết thử

Bạn đã viết dòng log này ở `CategoryService`:

```java
log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
```

Mỗi `{}` nhận một giá trị, theo thứ tự. Gộp hai nhóm rồi nhìn log:

```text
2026-12-27T21:46:12.295+07:00  INFO 11647 --- [expenses] [nio-8080-exec-4] c.e.expenses.category.CategoryService    : Merged category 1 into 2, moved 1 expenses
```

Từ trái sang: thời điểm, mức, số của tiến trình, tên app, **thread** đang chạy request, class ghi dòng này (tên package viết tắt), rồi nội dung. Nhiều request chạy cùng lúc thì các dòng xen vào nhau, và tên thread giúp bạn gỡ ra.

**Một lần khởi động hỏng.** Tắt app, chạy `docker compose stop` để tắt database, rồi bật app lại. Bỏ các dòng `at` đi, màn hình còn lại như sau:

```text
Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' ...
Caused by: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'flywayInitializer' ...
Caused by: org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException: Unable to obtain connection from database: ...
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.
Caused by: java.net.ConnectException: Connection refused (connect failed)
```

Đọc theo thứ tự này:

1. Tìm khung `APPLICATION FAILED TO START`. Có nó thì Spring đã viết sẵn lý do, đọc phần `Description` là đủ.
2. Không có thì kéo xuống `Caused by` **cuối cùng**, rồi đọc ngược lên một, hai cái. Ở đây là: không nối được tới `localhost:5432`.
3. Lỗi trong code của bạn thì tìm dòng `at com.example.expenses...` đầu tiên. Đó là chỗ để mở ra xem.

Chạy `docker compose start` rồi bật lại app.

## Bên trong máy

Vì sao nguyên nhân thật nằm dưới cùng? Driver không nối được nên ném `PSQLException`. Flyway bắt lấy, bọc trong lỗi của nó rồi ném tiếp. Spring lại bọc thêm. Java in lớp ngoài cùng trước, mỗi `Caused by` là bóc đi một lớp.

Còn khi bạn gọi `log.info(...)`, thư viện **Logback** hỏi trước: logger này đang ở mức nào? Tên logger là tên đầy đủ của class. Chưa ai đặt mức cho nó thì hỏi package cha, rồi cha của cha, tới `root`:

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

Vì vậy một dòng `logging.level.org.hibernate.SQL=debug` bật được riêng phần SQL.

Spring Boot in log ra **màn hình**, không tự ghi file. Đóng cửa sổ là mất. Trên server, Docker giữ phần chữ này lại, và `docker compose logs` đọc ra.

## Chỗ hay sai

**Ghi mật khẩu hoặc token.** Log được giữ lâu và nhiều người đọc. In cả request là lộ hết:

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

`toString` như vậy chỉ chặn được việc in cả object. Ai viết `request.password()` vào log thì vẫn lộ. Header `Authorization` cũng không được ghi: ai có token thì dùng được tài khoản đó tới khi token hết hạn.

**Đánh rơi stack trace.** `log.error("Lỗi: " + e.getMessage())` chỉ còn một câu, không biết hỏng ở dòng nào. Đưa cả exception vào cuối, không cần `{}`:

```java
log.error("Unexpected error", e);
```

**Dán nguyên log cho AI hỏi.** Xoá mật khẩu, token và email trong đó trước.

## Tự làm

Gây một lỗi 500 rồi tìm ra nó chỉ bằng log.

1. Ghi một khoản chi **không có nhóm** và nhớ `id` của nó.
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
