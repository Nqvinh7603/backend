---
title: Dockerfile cho Spring Boot
goal: Đóng app của bạn thành một image chạy được trên mọi máy có Docker, và biết vì sao lần build sau nhanh hơn lần đầu.
minutes: 35
---

App của bạn chạy bằng `./mvnw spring-boot:run`. Muốn chạy ở máy khác, máy đó phải có đúng JDK 25, có source code, và tải lại mọi thư viện. PostgreSQL thì bạn chỉ gõ một cái tên image là có. App của bạn cũng nên được như vậy.

## Nói dễ hiểu

**Dockerfile** là file ghi từng bước để làm ra một image. Docker đọc từ trên xuống, làm từng bước, rồi cất kết quả.

Image của bạn chỉ cần hai thứ lúc chạy: Java và app. JDK, Maven và source code chỉ cần lúc **đóng gói**. Vì vậy ta làm hai chặng. Chặng đầu đóng gói, chặng sau chỉ lấy thành phẩm. Cách này gọi là **multi-stage build**.

## Viết thử

**Bước 1.** Tạo `.dockerignore` ở thư mục gốc, cạnh `pom.xml`:

```text file=".dockerignore"
# Only pom.xml, the Maven wrapper and src are needed to build the image.
*
!pom.xml
!mvnw
!.mvn
!src
```

Dòng `*` bỏ qua tất cả, dấu `!` là trừ ra. Docker không nhìn thấy những file bị bỏ qua, nên `.env` không thể lọt vào image.

**Bước 2.** Tạo file tên `Dockerfile`, không có đuôi:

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
| `RUN` | Chạy một lệnh **lúc build** |
| `USER app` | Từ đây chạy bằng user `app`, không phải `root` (user có mọi quyền) |
| `EXPOSE` | Ghi chú app nghe ở cổng nào. Nó không mở cổng |
| `ENTRYPOINT` | Lệnh chạy **lúc bật container** |

Chặng một có thêm ba việc:

- `dependency:go-offline` tải thư viện về trước.
- `package` đóng app thành một file jar, bỏ qua test. Sắp tới bạn sẽ dựng CI, máy tự chạy test ở đó.
- `-Djarmode=tools … extract --layers` tách file jar thành thư viện và code của bạn.

`jdk` có trình biên dịch, `jre` chỉ có phần để chạy.

**Bước 3.** Build. `-t` đặt tên, dấu chấm là lấy file từ thư mục này:

```bash
docker build --progress=plain -t expense-tracker:local .
```

Lần đầu mất vài phút vì phải tải. Xong thì thử nhìn vào trong:

```bash
docker run --rm --entrypoint ls expense-tracker:local
docker run --rm --entrypoint id expense-tracker:local
```

```output
app.jar
lib
uid=999(app) gid=999(app) groups=999(app)
```

`--entrypoint` chạy lệnh khác thay cho `java`. Trong `/app` không có source code, và user là `app`.

## Bên trong máy

Mỗi lệnh tạo ra một **layer** (lớp): phần file mà lệnh đó thêm vào. Image là các lớp chồng lên nhau. Trước khi làm một bước, Docker hỏi: bước này và **mọi bước trước nó** có y như lần trước không. Có thì dùng lại lớp cũ. Bản thu nhỏ:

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

"Đóng gói" không đổi chữ nào mà vẫn phải làm lại, vì bước trước nó đã đổi. Vì vậy thứ ít đổi đứng trước.

Chặng hai cũng theo lý do đó. `docker history expense-tracker:local` cho thấy lớp thư viện nặng 55,3 MB, còn lớp code của bạn chỉ 43,6 kB. Sửa code rồi đưa lên server thì chỉ lớp nhỏ phải gửi đi.

## Chỗ hay sai

**Chép `src` trước khi tải thư viện.** Image vẫn đúng, nhưng sửa một chữ là tải lại mọi thư viện. Thử thật một lần: bước tải mất 354 giây, trong khi đúng thứ tự thì nó được dùng lại ngay. Số trên máy bạn tuỳ vào mạng.

**Đưa bí mật vào image.** `ENV JWT_SECRET=...` hay `COPY .env` nằm lại trong image. Ai tải image về cũng đọc được, kể cả khi một bước sau đã xoá file đó. Bí mật được đưa vào lúc bật container.

## Tự làm

1. Build như trên, rồi sửa một câu báo lỗi trong `AuthService` và build lại. Tìm hai dòng này, số ở đầu dòng có thể khác:

```text
#11 [build 5/8] RUN ./mvnw -B -q dependency:go-offline
#11 CACHED
```

`CACHED` là dùng lại. Bước `[build 7/8] RUN ./mvnw -B -q package` thì phải chạy thật.

2. Trả câu báo lỗi về như cũ, build lần nữa.
3. Bật app trong container:

```bash
docker run --rm expense-tracker:local
```

Bạn đã đúng khi log có hai ý này, rồi container tự tắt:

```text
Starting ExpensesApplication v0.0.1-SNAPSHOT using Java 25.0.5.1 with PID 1 (/app/app.jar started by app in /app)
Message    : Connection to localhost:5432 refused.
```

App đã chạy trong image. Nó chỉ chưa tìm thấy database, và bài sau nối hai thứ lại.

## Tự kiểm tra

::::deep[Vì sao không dùng luôn image có JDK và Maven để chạy app?]
Chạy được, nhưng nặng hơn, và ai chiếm được container thì có sẵn trình biên dịch cùng source code của bạn.
::::

::::deep[Bạn thêm một thư viện vào `pom.xml`. Những bước nào phải làm lại?]
Từ `COPY mvnw pom.xml ./` trở xuống, gồm cả bước tải thư viện. Bước đó đổi thì mọi bước sau nó đều mất lớp cũ.
::::

::::deep[`RUN java …` và `ENTRYPOINT ["java", …]` khác nhau thế nào?]
`RUN` chạy một lần lúc build, kết quả nằm trong image. `ENTRYPOINT` chưa chạy gì lúc build, nó được chạy mỗi khi bật container.
::::

## Khi phỏng vấn hỏi

:::interview[Dockerfile cho app Spring Boot của bạn có gì đáng chú ý?]{level=junior}
**Em build nhiều chặng: chặng đầu dùng JDK để đóng gói, chặng sau chỉ có JRE và app, chạy bằng user thường.**

Em chép `pom.xml` và tải thư viện trước khi chép source, nên sửa code không phải tải lại. File jar được tách lớp, nên mỗi lần đưa lên chỉ gửi phần code nhỏ. Bí mật không nằm trong image mà được truyền vào lúc chạy.
:::
