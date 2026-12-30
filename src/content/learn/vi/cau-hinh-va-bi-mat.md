---
title: Cấu hình và bí mật
goal: Chạy cùng một bản app ở nhiều nơi mà không sửa code, và giữ mật khẩu ở ngoài Git.
minutes: 35
---

`application.properties` đang ghi database ở `localhost`, mật khẩu `expenses`. Lên server thì cả hai phải khác. Nếu sửa file rồi build lại cho từng nơi, có ngày bạn quên sửa ngược: app trên máy bạn ghi vào database thật, hoặc mật khẩu thật nằm trên GitHub.

## Đọc biến môi trường trong application.properties

**Build một bản app duy nhất, mỗi nơi chạy tự truyền cấu hình vào bằng biến môi trường.**

Cấu hình (configuration) là những giá trị đổi theo nơi chạy. Biến môi trường (environment variable) là cặp tên và giá trị chương trình nhận lúc khởi động, như `JWT_SECRET` bạn đã dùng.

```properties
# The defaults match compose.yaml, so the app runs on your machine without any setup.
# On the server, compose.prod.yaml sets DB_URL, DB_USER and DB_PASSWORD.
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/expenses}
spring.datasource.username=${DB_USER:expenses}
spring.datasource.password=${DB_PASSWORD:expenses}
```

`${DB_URL:...}` lấy biến `DB_URL` nếu có, không có thì dùng giá trị mặc định sau dấu hai chấm đầu tiên. File `compose.prod.yaml` sẽ có ở bài Docker Compose.

Thử truyền một mật khẩu sai. Trên macOS, Linux:

```bash
DB_PASSWORD=sai ./mvnw spring-boot:run
```

PowerShell:

```text
$env:DB_PASSWORD='sai'
.\mvnw.cmd spring-boot:run
Remove-Item Env:DB_PASSWORD
```

App bỏ qua giá trị mặc định, dùng mật khẩu sai và dừng:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

Biến chỉ có tác dụng trong cửa sổ dòng lệnh đã đặt nó, IntelliJ không thấy.

## Giữ bí mật ngoài Git với .env và .gitignore

**Bí mật (secret) như mật khẩu server và `JWT_SECRET` không bao giờ được đưa lên Git.**

| Giá trị | Lên Git? | Vì sao |
| --- | --- | --- |
| Mật khẩu `expenses` | Được | Database chỉ mở cho máy bạn, dữ liệu để thử |
| Mật khẩu server | Không | Có nó thì có thể vào database |
| `JWT_SECRET` | Không | Có nó thì tự tạo được token đăng nhập |

Trên server, bí mật nằm trong file `.env`. Trong Git chỉ có bản mẫu `.env.example` ghi tên biến, đặt ở thư mục gốc:

```text
# Copy this file to .env on the server and fill in real values. Never commit .env.

# Make one with: openssl rand -hex 24
DB_PASSWORD=replace-me

# Make one with: openssl rand -base64 48
JWT_SECRET=replace-me
```

Kiểm tra `.gitignore` có hai dòng này. Dấu `!` nghĩa là "trừ file này ra":

```text
.env
!.env.example
```

- Docker Compose đọc `.env`. Spring Boot không tự đọc, nên `./mvnw` không thấy các biến đó.
- Lỡ commit một bí mật thì đổi nó ngay. Xoá ở commit sau chưa đủ, vì lịch sử Git vẫn giữ.
- Đổi `JWT_SECRET` thì mọi token đã phát mất hiệu lực, ai cũng phải đăng nhập lại.

## Ghi đè cấu hình Spring theo thứ tự ưu tiên

**Nhiều nguồn cùng đặt một giá trị thì Spring lấy nguồn có ưu tiên cao hơn.**

Ba nguồn hay gặp, từ cao tới thấp:

1. Tham số dòng lệnh: `--server.port=8082`
2. Biến môi trường: `SERVER_PORT=8081`
3. `application.properties` trong app

Đặt cả hai nguồn đầu thì:

```text
Tomcat started on port 8082 (http) with context path '/'
```

Biến môi trường ghi đè được mọi dòng trong `application.properties`. Tên biến không có dấu chấm, nên `app.jwt.lifetime` viết thành `APP_JWT_LIFETIME`.

## Kiểm tra JWT_SECRET bị thiếu lúc khởi động

**Thiếu biến thì record cấu hình nhận nguyên chuỗi `${JWT_SECRET}`, nên phải kiểm tra giá trị lúc khởi động.**

Đoạn Java này mô phỏng cách Spring thay `${...}` bằng giá trị thật:

```java run
import java.util.Map;

public class Main {
    static String resolve(String text, Map<String, String> env) {
        String inside = text.substring(2, text.length() - 1);
        int colon = inside.indexOf(':');
        String name = colon < 0 ? inside : inside.substring(0, colon);
        if (env.containsKey(name)) {
            return env.get(name);
        }
        return colon < 0 ? text : inside.substring(colon + 1);
    }

    public static void main(String[] args) {
        Map<String, String> env = Map.of("DB_USER", "app_user");
        IO.println(resolve("${DB_USER:expenses}", env));
        IO.println(resolve("${DB_PASSWORD:expenses}", env));
        IO.println(resolve("${JWT_SECRET}", env));
    }
}
```

```output
app_user
expenses
${JWT_SECRET}
```

App dừng ngay lúc khởi động là nhờ `@Size(min = 32)` trong record `JwtProperties`:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

| Kiểm tra bằng | Khi thiếu biến |
| --- | --- |
| `@NotNull` | App vẫn chạy, vì chuỗi đó khác `null` |
| `@Size`, tên biến `JWT_SECRET` | App dừng, vì chuỗi chỉ dài 13 ký tự |
| `@Size`, tên biến `EXPENSE_TRACKER_JWT_SIGNING_SECRET` | App vẫn chạy, vì chuỗi dài 37 ký tự. Ai đọc code cũng biết khoá |

Ai quản trị server, hoặc dùng được Docker trên đó, vẫn đọc được biến môi trường.

## Tự làm

1. Sửa ba dòng `spring.datasource` như trên. Chạy app không đặt biến `DB_...` nào: app vẫn chạy như trước.
2. Chạy app ở cổng khác, trong cửa sổ đã đặt `JWT_SECRET`. PowerShell thì đặt `$env:SERVER_PORT='8081'` trước:

```bash
SERVER_PORT=8081 ./mvnw spring-boot:run
```

Log phải ghi `Tomcat started on port 8081`.

3. Tạo file `.env` với một dòng `JWT_SECRET=thu`, rồi hỏi Git:

```bash
git check-ignore .env
git log --oneline --all -- .env
```

Bạn đã đúng khi lệnh đầu in ra `.env` (Git bỏ qua nó) và lệnh sau không in gì (nó chưa từng được commit). Xoá file `.env` đó, rồi commit phần còn lại.

## Tự kiểm tra

::::deep[Vì sao `JWT_SECRET` không có giá trị mặc định mà `DB_PASSWORD` thì có?]
Mật khẩu mặc định chỉ mở được database thử trên máy bạn. Khoá JWT mặc định thì nằm trên GitHub, và nếu server lỡ dùng khoá đó thì ai cũng tự ký được token.
::::

::::deep[Trên server quên đặt `DB_URL` thì chuyện gì xảy ra?]
App dùng giá trị mặc định và tìm database ở `localhost`. Thường nó dừng vì không nối được, và thông báo không nhắc gì tới biến bạn quên.
::::

::::deep[Vì sao không làm hai file, `application-server.properties` có mật khẩu thật, rồi để repo private?]
Ai vào được repo, kể cả máy build, đều đọc được mật khẩu. Đổi mật khẩu cũng phải build lại.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn quản lý cấu hình và mật khẩu cho từng môi trường thế nào?]{level=junior}
**Em build một bản app duy nhất, còn giá trị riêng của từng nơi thì đưa vào bằng biến môi trường. Bí mật không bao giờ nằm trong Git.**

Trong repo chỉ có `.env.example` ghi tên các biến. App kiểm tra bí mật lúc khởi động và không chạy khi thiếu, để phát hiện lỗi ngay lúc deploy (đưa app lên server).
:::
