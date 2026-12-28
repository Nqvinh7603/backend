---
title: Cấu hình và bí mật
goal: Chạy cùng một bản app ở nhiều nơi mà không sửa code, và giữ mật khẩu ở ngoài Git.
minutes: 35
---

Trên máy bạn, database ở `localhost` với mật khẩu `expenses`. Trên server, địa chỉ khác và mật khẩu khác. Sửa file rồi build lại cho từng nơi thì có ngày bạn nối nhầm database, hoặc đẩy mật khẩu thật lên GitHub.

## Nói dễ hiểu

**Cấu hình** (configuration) là những giá trị đổi theo nơi app chạy, như địa chỉ database hay cổng.

**Bí mật** (secret) là loại cấu hình mà ai có được thì làm được việc thay app: mật khẩu database, khoá ký JWT.

**Biến môi trường** (environment variable) là cặp tên và giá trị mà một chương trình nhận lúc được bật lên. Bạn đã dùng một biến: `JWT_SECRET`. App giữ nguyên, mỗi nơi đưa vào giá trị riêng.

## Viết thử

**Bước 1.** Trong `application.properties`, thay ba dòng `spring.datasource`:

```properties
# The defaults match compose.yaml, so the app runs on your machine without any setup.
# On the server, compose.prod.yaml sets DB_URL, DB_USER and DB_PASSWORD.
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/expenses}
spring.datasource.username=${DB_USER:expenses}
spring.datasource.password=${DB_PASSWORD:expenses}
```

`${TÊN:mặc định}` nghĩa là: có biến `TÊN` thì lấy, không có thì dùng phần sau dấu hai chấm **đầu tiên**. File `compose.prod.yaml` sẽ có ở bài Docker Compose.

**Bước 2.** Thử đưa vào mật khẩu sai. macOS, Linux:

```bash
DB_PASSWORD=sai ./mvnw spring-boot:run
```

PowerShell:

```text
$env:DB_PASSWORD='sai'
.\mvnw.cmd spring-boot:run
Remove-Item Env:DB_PASSWORD
```

App dừng, và `Caused by` cuối cùng là:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

Vậy là biến môi trường đã thắng giá trị mặc định.

**Bước 3.** Tạo `.env.example` ở thư mục gốc. Nó liệt kê **tên** các biến mà server cần, không có giá trị thật:

```text
# Copy this file to .env on the server and fill in real values. Never commit .env.

# Make one with: openssl rand -hex 24
DB_PASSWORD=replace-me

# Make one with: openssl rand -base64 48
JWT_SECRET=replace-me
```

Kiểm tra `.gitignore` có hai dòng này. Dấu `!` là "trừ file này ra":

```text
.env
!.env.example
```

Cái gì vào Git, cái gì không:

| Giá trị | Vào Git? |
| --- | --- |
| `spring.jpa.open-in-view=false` | Có, vì nơi nào cũng như nhau |
| Mật khẩu `expenses` của database trên máy bạn | Được, vì cổng chỉ mở cho máy bạn và dữ liệu là đồ thử |
| `.env.example` | Có, chỉ có tên biến |
| `.env`, mật khẩu trên server, `JWT_SECRET` | **Không bao giờ** |

## Bên trong máy

Lúc khởi động, Spring gom cấu hình từ nhiều nguồn. Một tên có ở nhiều nơi thì nguồn mạnh hơn thắng. Ba nguồn hay gặp, từ mạnh tới yếu:

1. Tham số dòng lệnh: `--server.port=8082`
2. Biến môi trường: `SERVER_PORT=8081`
3. `application.properties` trong app

Đặt cả hai cái đầu cùng lúc thì log ghi:

```text
Tomcat started on port 8082 (http) with context path '/'
```

Tên biến môi trường không có dấu chấm, nên `app.jwt.lifetime` viết thành `APP_JWT_LIFETIME`. Dòng nào trong file cũng ghi đè được như vậy.

Sau đó Spring thay các chỗ `${...}`. Bản thu nhỏ:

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

Dòng cuối không phải lỗi gõ. Khi đổ cấu hình vào record như `JwtProperties`, biến nào không có giá trị thì Spring Boot **để nguyên chữ** `${JWT_SECRET}`.

## Chỗ hay sai

**Tin rằng thiếu bí mật thì Spring sẽ báo.** Thứ chặn lại là `@Size(min = 32)` mà bạn viết trong `JwtProperties`:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

`@NotNull` để lọt, vì một dòng chữ thì không phải `null`. `@Size` chặn được cũng nhờ may: `${JWT_SECRET}` chỉ dài 13 ký tự. Đặt tên biến là `EXPENSE_TRACKER_JWT_SIGNING_SECRET` thì dòng chữ dài 37 ký tự, và app khởi động bình thường với một khoá mà ai đọc code cũng biết.

**Tưởng Spring Boot tự đọc `.env`.** Chỉ Docker Compose đọc file đó. Biến đặt trong một cửa sổ dòng lệnh cũng không sang IntelliJ hay cửa sổ khác.

**Lỡ commit bí mật.** Đổi bí mật ngay, xoá khỏi code là chưa đủ. `JWT_SECRET` mới làm mọi token đã phát mất hiệu lực, ai cũng phải đăng nhập lại.

**Tưởng biến môi trường là két sắt.** Nó giữ bí mật ở ngoài Git và ngoài file app. Người có quyền quản trị server, hoặc dùng được Docker trên đó, vẫn đọc được.

## Tự làm

1. Sửa file như bước 1. Chạy app không đặt biến `DB_...` nào: app vẫn chạy như trước.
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
Mật khẩu mặc định chỉ mở được database thử trên máy bạn. Khoá JWT mặc định thì nằm trên GitHub, và server lỡ dùng nó thì ai cũng tự ký được token.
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

Trong repo chỉ có `.env.example` ghi tên các biến. App kiểm tra bí mật lúc khởi động và không chạy khi thiếu, để lỗi lộ ra ngay lúc deploy.
:::
