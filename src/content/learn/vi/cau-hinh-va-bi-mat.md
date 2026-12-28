---
title: Cấu hình và bí mật
goal: Chạy cùng một bản app ở nhiều nơi mà không sửa code, và giữ mật khẩu ở ngoài Git.
minutes: 35
---

`application.properties` đang ghi database ở `localhost`, mật khẩu `expenses`. Lên server thì địa chỉ khác, mật khẩu cũng phải khác. Sửa file rồi build lại cho từng nơi thì được, cho tới hôm bạn quên sửa ngược lại: hoặc app trên máy bạn ghi vào database thật, hoặc mật khẩu thật nằm trên GitHub.

Những giá trị đổi theo nơi chạy như vậy gọi là cấu hình (configuration). Tốt hơn là chỉ có một bản app, nơi nào chạy thì nơi đó đưa cấu hình vào.

## Chừa chỗ trong application.properties

Bạn đã đưa giá trị vào kiểu này một lần, với `JWT_SECRET`. Nó là biến môi trường (environment variable): một cặp tên và giá trị mà chương trình nhận lúc được bật lên. Làm y vậy cho ba dòng `spring.datasource`:

```properties
# The defaults match compose.yaml, so the app runs on your machine without any setup.
# On the server, compose.prod.yaml sets DB_URL, DB_USER and DB_PASSWORD.
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/expenses}
spring.datasource.username=${DB_USER:expenses}
spring.datasource.password=${DB_PASSWORD:expenses}
```

`${DB_URL:...}` nghĩa là có biến `DB_URL` thì lấy, không có thì dùng phần sau dấu hai chấm đầu tiên. File `compose.prod.yaml` nhắc trong ghi chú sẽ có ở bài Docker Compose.

Thử đưa vào một mật khẩu sai. macOS, Linux:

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

App đã dùng mật khẩu bạn đưa, bỏ qua giá trị mặc định. Biến đặt trong một cửa sổ dòng lệnh không sang IntelliJ hay cửa sổ khác.

## Cái gì được lên GitHub

Mật khẩu `expenses` nằm trong file thì được, vì cổng database chỉ mở cho máy bạn và dữ liệu là đồ thử. Mật khẩu trên server và `JWT_SECRET` thì không bao giờ. Ai có chúng là làm được việc thay app, nên người ta gọi riêng loại này là bí mật (secret).

Trên server, bí mật sẽ nằm trong một file tên `.env`. Để người dựng server biết phải điền gì, trong Git có một bản mẫu chỉ ghi tên biến. Tạo `.env.example` ở thư mục gốc:

```text
# Copy this file to .env on the server and fill in real values. Never commit .env.

# Make one with: openssl rand -hex 24
DB_PASSWORD=replace-me

# Make one with: openssl rand -base64 48
JWT_SECRET=replace-me
```

Rồi kiểm tra `.gitignore` có hai dòng này. Dấu `!` là "trừ file này ra":

```text
.env
!.env.example
```

File `.env` đó do Docker Compose đọc. Spring Boot không tự đọc nó, nên `./mvnw` chạy cạnh file này cũng không thấy biến nào.

Lỡ commit một bí mật rồi thì đổi bí mật ngay. Xoá ở commit sau chưa đủ, lịch sử Git vẫn giữ. Đổi `JWT_SECRET` làm mọi token đã phát mất hiệu lực, ai cũng phải đăng nhập lại.

## Hai nơi cùng đặt một giá trị

Lúc khởi động, Spring gom cấu hình từ nhiều nguồn. Ba nguồn hay gặp, xếp từ mạnh tới yếu:

1. Tham số dòng lệnh: `--server.port=8082`
2. Biến môi trường: `SERVER_PORT=8081`
3. `application.properties` trong app

Đặt hai cái đầu cùng lúc thì cái mạnh hơn thắng:

```text
Tomcat started on port 8082 (http) with context path '/'
```

Tên biến môi trường không có dấu chấm, nên `app.jwt.lifetime` viết thành `APP_JWT_LIFETIME`. Dòng nào trong file cũng ghi đè được như vậy.

## Quên JWT_SECRET

Gom xong, Spring thay các chỗ `${...}`. Viết ra bằng Java thì việc đó chỉ ngần này:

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

Dòng cuối không in nhầm. Khi đổ cấu hình vào record như `JwtProperties`, biến nào không có giá trị thì Spring Boot để nguyên chữ `${JWT_SECRET}`. App của bạn không chạy được là nhờ `@Size(min = 32)` bạn viết trong record đó:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

`@NotNull` để lọt, vì một dòng chữ thì không phải `null`. `@Size` chặn được cũng có phần may: `${JWT_SECRET}` chỉ dài 13 ký tự. Đặt tên biến là `EXPENSE_TRACKER_JWT_SIGNING_SECRET` thì dòng chữ dài 37 ký tự, và app khởi động bình thường với một khoá mà ai đọc code cũng biết.

Biến môi trường cũng không phải két sắt. Ai quản trị server, hoặc dùng được Docker trên đó, vẫn đọc được.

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
