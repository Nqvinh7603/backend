---
title: Dockerfile cho Spring Boot
goal: Đóng app của bạn thành một image chạy được trên mọi máy có Docker, và biết vì sao lần build sau nhanh hơn lần đầu.
minutes: 35
---

Có người muốn chạy thử app của bạn trên máy họ. Họ phải cài đúng JDK 25, tải source code về, rồi đợi Maven kéo hết thư viện. Còn PostgreSQL thì chỉ gõ một cái tên image là có.

App của bạn cũng đóng thành image được. Các bước tạo image được ghi trong một file tên `Dockerfile`, Docker đọc file này từ trên xuống và chạy từng lệnh.

## File .dockerignore giữ .env ngoài image

Lúc tạo image, Docker lấy file từ thư mục dự án. File `.env` chứa mật khẩu và khoá bí mật nên không được đưa vào image. Tạo `.dockerignore` ở thư mục gốc, cạnh `pom.xml`:

```text file=".dockerignore"
# Only pom.xml, the Maven wrapper and src are needed to build the image.
*
!pom.xml
!mvnw
!.mvn
!src
```

Dòng `*` bỏ qua tất cả, dấu `!` đánh dấu file được giữ lại. Lệnh `COPY` không thấy những file bị bỏ qua, nên `.env` không thể lọt vào image.

Cũng đừng viết `ENV JWT_SECRET=...` trong Dockerfile. Mật khẩu hay khoá đã nằm trong image thì ai tải image về cũng đọc được, kể cả khi một bước sau đã xoá nó. Hãy truyền chúng vào lúc bật container.

## Dockerfile multi-stage tách bước build và bước chạy

Để đóng gói app thì cần JDK, Maven và source code. Để chạy thì chỉ cần Java và app. Vì vậy Dockerfile dưới đây có hai chặng, mỗi chặng bắt đầu bằng một dòng `FROM`: chặng đầu đóng gói app, chặng sau chỉ chép app đã đóng gói sang. Cách này gọi là multi-stage build. Tạo file tên `Dockerfile`, không có đuôi:

```dockerfile file="Dockerfile"
# Stage 1: build the jar with the JDK. Nothing from this stage ends up in the final image unless we copy it.
FROM eclipse-temurin:25-jdk-noble AS build
WORKDIR /build

# Dependencies change rarely. Downloading them in their own step lets Docker reuse it when only the code changed.
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -B -q dependency:go-offline

COPY src src
# The tests already ran in CI, and they need Docker themselves.
RUN ./mvnw -B -q package -DskipTests && cp target/expenses-*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination layers

# Stage 2: only the Java runtime and our app.
FROM eclipse-temurin:25-jre-noble
WORKDIR /app
RUN useradd --system --no-create-home app

# From the part that changes least to the part that changes most.
COPY --from=build /build/layers/dependencies/ ./
COPY --from=build /build/layers/spring-boot-loader/ ./
COPY --from=build /build/layers/snapshot-dependencies/ ./
COPY --from=build /build/layers/application/ ./

USER app
EXPOSE 8080
# By default Java uses only a quarter of the container's memory for objects.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
```

| Lệnh | Nghĩa |
| --- | --- |
| `FROM … AS build` | Bắt đầu từ image có sẵn, đặt tên chặng là `build` |
| `WORKDIR` | Thư mục làm việc trong image |
| `COPY` | Chép file vào. Có `--from=build` thì chép từ chặng trước |
| `RUN` | Chạy một lệnh lúc build |
| `USER app` | Từ đây chạy bằng user `app`, không phải `root` (user có mọi quyền) |
| `EXPOSE` | Ghi chú app nghe ở cổng nào. Nó không mở cổng |
| `ENTRYPOINT` | Lệnh chạy lúc bật container |

Trong chặng đầu, `dependency:go-offline` tải thư viện về trước, `package` đóng app thành một file jar, tức là một file chứa code đã biên dịch cùng các thư viện. Test được bỏ qua vì sắp tới có CI, hệ thống tự chạy test mỗi khi bạn đẩy code lên. `-Djarmode=tools … extract --layers` tách file jar thành phần thư viện và phần code của bạn. Mục về layer cache bên dưới giải thích lý do.

Image `jdk` ở chặng đầu có trình biên dịch, image `jre` ở chặng sau chỉ có phần cần để chạy Java.

## Lệnh docker build tạo image từ Dockerfile

`-t` đặt tên cho image, dấu chấm ở cuối bảo Docker lấy file từ thư mục hiện tại:

```bash
docker build --progress=plain -t expense-tracker:local .
```

Lần đầu mất vài phút vì phải tải thư viện. Build xong, hãy xem trong image có gì. `--entrypoint` cho phép chạy một lệnh khác thay cho `java`:

```bash
docker run --rm --entrypoint ls expense-tracker:local
docker run --rm --entrypoint id expense-tracker:local
```

```output
app.jar
lib
uid=999(app) gid=999(app) groups=999(app)
```

Trong image không có source code, không có Maven, và app chạy bằng user `app`.

## Layer cache giúp Docker build lại nhanh hơn

Lần build thứ hai nhanh hơn hẳn. Mỗi lệnh làm thay đổi file, như `COPY` và `RUN`, tạo ra một layer (lớp) chứa thay đổi đó, và Docker lưu các lớp lại. Trước khi chạy một bước, Docker kiểm tra bước này và mọi bước trước nó có giống hệt lần build trước không, với `COPY` thì so cả nội dung file. Nếu giống, Docker dùng lại lớp cũ, gọi là layer cache. Chương trình dưới đây mô phỏng quy tắc đó:

```java run
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Main {
    static final Set<String> cache = new HashSet<>();

    static void build(List<String> steps) {
        String key = "";
        for (String step : steps) {
            key = key + " > " + step;
            boolean isNew = cache.add(key);
            System.out.println((isNew ? "LÀM      " : "DÙNG LẠI ") + step);
        }
    }

    public static void main(String[] args) {
        build(List.of("chép pom.xml", "tải thư viện", "chép src bản 1", "đóng gói"));
        System.out.println("--- sửa một dòng code");
        build(List.of("chép pom.xml", "tải thư viện", "chép src bản 2", "đóng gói"));
    }
}
```

```output
LÀM      chép pom.xml
LÀM      tải thư viện
LÀM      chép src bản 1
LÀM      đóng gói
--- sửa một dòng code
DÙNG LẠI chép pom.xml
DÙNG LẠI tải thư viện
LÀM      chép src bản 2
LÀM      đóng gói
```

Bước "đóng gói" không đổi chữ nào mà vẫn phải làm lại, vì bước ngay trước nó đã đổi. Vì vậy thứ ít thay đổi nên đặt ở trên. Nếu chép `src` trước khi tải thư viện, mỗi lần sửa code Docker phải tải lại toàn bộ thư viện. Trong một lần chạy thử, riêng bước tải mất 354 giây.

File jar được tách ra cũng vì lý do này. `docker history expense-tracker:local` cho thấy lớp thư viện nặng 55,3 MB, lớp code của bạn 43,6 kB. Sửa code rồi đưa lên server thì chỉ lớp nhỏ phải gửi đi.

## Tự làm

1. Build như trên, rồi sửa một câu báo lỗi trong `AuthService` và build lại. Tìm hai dòng này, số ở đầu dòng có thể khác:

```text
#11 [build 5/8] RUN ./mvnw -B -q dependency:go-offline
#11 CACHED
```

`CACHED` nghĩa là Docker dùng lại lớp cũ. Bước `[build 7/8] RUN ./mvnw -B -q package` thì phải chạy lại.

2. Trả câu báo lỗi về như cũ, build lần nữa.
3. Bật app trong container:

```bash
docker run --rm expense-tracker:local
```

Bạn đã làm đúng khi log có hai dòng này, rồi container tự tắt:

```text
Starting ExpensesApplication v0.0.1-SNAPSHOT using Java 25.0.5.1 with PID 1 (/app/app.jar started by app in /app)
Message    : Connection to localhost:5432 refused.
```

App đã khởi động được trong container. Nó dừng vì chưa kết nối được tới database, bài sau sẽ làm việc đó.

## Tự kiểm tra

::::deep[Vì sao không dùng luôn image có JDK và Maven để chạy app?]
Chạy được, nhưng nặng hơn, và ai chiếm được container thì có sẵn trình biên dịch cùng source code của bạn.
::::

::::deep[Bạn thêm một thư viện vào `pom.xml`. Những bước nào phải làm lại?]
Từ `COPY mvnw pom.xml ./` trở xuống, gồm cả bước tải thư viện. Khi bước đó đổi, mọi bước sau nó đều không dùng lại được lớp cũ.
::::

::::deep[`RUN java …` và `ENTRYPOINT ["java", …]` khác nhau thế nào?]
`RUN` chạy một lần lúc build, kết quả nằm trong image. `ENTRYPOINT` chưa chạy gì lúc build, nó được chạy mỗi khi bật container.
::::

## Khi phỏng vấn hỏi

:::interview[Dockerfile cho app Spring Boot của bạn có gì đáng chú ý?]{level=junior}
**Em build nhiều chặng: chặng đầu dùng JDK để đóng gói, chặng sau chỉ có JRE và app, chạy bằng user thường.**

Em chép `pom.xml` và tải thư viện trước khi chép source, nên sửa code không phải tải lại. File jar được tách lớp, nên mỗi lần đưa lên chỉ gửi phần code nhỏ. Bí mật không nằm trong image mà được truyền vào lúc chạy.
:::
