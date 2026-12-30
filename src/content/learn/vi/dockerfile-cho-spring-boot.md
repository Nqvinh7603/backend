---
title: Dockerfile cho Spring Boot
goal: Đóng app của bạn thành một image chạy được trên mọi máy có Docker, và biết vì sao lần build sau nhanh hơn lần đầu.
minutes: 35
---

Muốn chạy thử app của bạn, người khác phải cài đúng JDK 25, tải source code về, rồi đợi Maven kéo hết thư viện. Đóng app thành image thì họ chỉ cần Docker. Các bước ghi trong file `Dockerfile`, Docker đọc từ trên xuống và chạy từng lệnh.

## File .dockerignore giữ .env ngoài image

**`.dockerignore` chặn file `.env` chứa mật khẩu, không cho lọt vào image.**

Tạo `.dockerignore` ở thư mục gốc, cạnh `pom.xml`:

```text file=".dockerignore"
# Only pom.xml, the Maven wrapper and src are needed to build the image.
*
!pom.xml
!mvnw
!.mvn
!src
```

Dòng `*` bỏ qua tất cả, dấu `!` giữ lại một file. Lệnh `COPY` không thấy những file bị bỏ qua.

Cũng đừng viết `ENV JWT_SECRET=...` trong Dockerfile. Ai tải image về cũng đọc được khoá đó, kể cả khi một bước sau đã xoá nó. Hãy truyền mật khẩu và khoá vào lúc bật container.

## Dockerfile multi-stage tách bước build và bước chạy

**Chặng đầu dùng JDK và Maven để đóng gói app, chặng sau chỉ giữ Java và app đã đóng gói.**

Cách này gọi là multi-stage build, mỗi chặng bắt đầu bằng `FROM`. Tạo file tên `Dockerfile`, không có đuôi:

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
| `COPY` | Chép file vào. `--from=build` là chép từ chặng trước |
| `RUN` | Chạy một lệnh lúc build |
| `USER app` | Từ đây chạy bằng `app`, không phải `root` (user có mọi quyền) |
| `EXPOSE` | Ghi chú app nghe ở cổng nào, không mở cổng |
| `ENTRYPOINT` | Lệnh chạy lúc bật container |

Ba lệnh `RUN` ở chặng đầu:

1. Tải thư viện về trước.
2. Đóng code đã biên dịch và thư viện thành một file jar. Bỏ qua test vì sắp tới có CI, hệ thống tự chạy test mỗi khi bạn đẩy code lên.
3. Tách file jar thành phần thư viện và phần code của bạn, lý do ở mục layer cache bên dưới.

## Lệnh docker build tạo image từ Dockerfile

**`docker build` tạo ra image chỉ có app và thư viện, không có source code hay Maven.**

`-t` đặt tên cho image, dấu chấm ở cuối là lấy file từ thư mục hiện tại:

```bash
docker build --progress=plain -t expense-tracker:local .
```

Lần đầu mất vài phút vì phải tải thư viện. Build xong, xem trong image có gì. `--entrypoint` chạy một lệnh khác thay cho `java`:

```bash
docker run --rm --entrypoint ls expense-tracker:local
docker run --rm --entrypoint id expense-tracker:local
```

```output
app.jar
lib
uid=999(app) gid=999(app) groups=999(app)
```

## Layer cache giúp Docker build lại nhanh hơn

**Docker dùng lại các bước giống hệt lần build trước, từ bước đầu tiên bị đổi trở đi thì làm lại.**

Mỗi lệnh làm thay đổi file, như `COPY` và `RUN`, tạo ra một layer (lớp) được lưu lại, gọi là layer cache. Với `COPY`, Docker so cả nội dung file. Chương trình này mô phỏng quy tắc đó:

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

Bước "đóng gói" phải làm lại vì bước ngay trước nó đã đổi. Vì vậy hãy đặt thứ ít thay đổi ở trên. Chép `src` trước thì mỗi lần sửa code phải tải lại mọi thư viện, một lần chạy thử mất 354 giây.

File jar được tách cũng vì vậy. `docker history expense-tracker:local` cho thấy lớp thư viện nặng 55,3 MB, lớp code 43,6 kB. Sửa code thì chỉ lớp nhỏ phải gửi lên server.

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
