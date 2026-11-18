---
title: "12-Factor App: 12 nguyên tắc cho ứng dụng chạy trên cloud, áp dụng với Spring Boot và Kubernetes"
description: "Đi qua 12 yếu tố của 12factor.net với Java 21, Spring Boot 3, Docker và Kubernetes: config qua biến môi trường, build/release/run, process không trạng thái, graceful shutdown có chạy thử với SIGTERM, log ra stdout, migration là admin process, và những chỗ đã lỗi thời sau hơn mười năm."
date: 2026-11-18
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [twelve-factor, cloud-native, externalized-config, graceful-shutdown, stateless-service]
---

Cùng một ứng dụng Spring Boot, có team scale từ 2 lên 20 pod trong một phút và rollback trong 30 giây; có team phải build lại jar cho từng môi trường, sửa cấu hình bằng tay trên server, và mỗi lần scale lại lo mất session. Khác biệt thường nằm ở cách ứng dụng được viết, không ở công cụ.

**The Twelve-Factor App** là bộ 12 nguyên tắc do Adam Wiggins và các kỹ sư Heroku viết năm 2011, đúc kết từ việc vận hành hàng trăm nghìn ứng dụng trên Heroku. Từ tháng 11/2024 nó được mở mã nguồn và do cộng đồng duy trì. Hơn mười năm sau, phần lớn các nguyên tắc vẫn là nền của Docker, Kubernetes và mọi nền tảng cloud: một container image chạy được ở mọi môi trường chính là một ứng dụng 12-factor.

Bài này đi qua từng yếu tố: nó nói gì, làm thế nào với Java 21 + Spring Boot 3 + Docker + Kubernetes, lỗi hay gặp, và chỗ nào đã cần hiểu lại. Có một ứng dụng Java nhỏ chỉ dùng JDK để thử config qua môi trường và graceful shutdown, mình đã chạy với JDK 21.

## Tổng quan

| # | Yếu tố | Một câu |
| --- | --- | --- |
| I | Codebase | Một codebase trong version control, nhiều lần deploy |
| II | Dependencies | Khai báo và cô lập dependency tường minh |
| III | Config | Lưu config trong môi trường |
| IV | Backing services | Coi dịch vụ phụ trợ là tài nguyên gắn vào |
| V | Build, release, run | Tách hẳn giai đoạn build và run |
| VI | Processes | Chạy ứng dụng như một hay nhiều process không trạng thái |
| VII | Port binding | Cung cấp dịch vụ qua port binding |
| VIII | Concurrency | Scale ra bằng mô hình process |
| IX | Disposability | Khởi động nhanh, tắt êm |
| X | Dev/prod parity | Giữ dev, staging, production giống nhau nhất có thể |
| XI | Logs | Coi log là dòng sự kiện |
| XII | Admin processes | Chạy việc quản trị như process chạy một lần |


## I. Codebase: một codebase, nhiều deploy

Một ứng dụng = một repo (hoặc một thư mục rõ ràng trong monorepo). Staging, production, máy dev đều là **deploy** của cùng codebase, có thể ở các commit khác nhau. Nhiều ứng dụng dùng chung code thì tách code đó thành thư viện có version, không copy.

Dấu hiệu vi phạm: nhiều repo cùng là "một ứng dụng" và luôn phải deploy cùng lúc (thật ra là một distributed monolith).

## II. Dependencies: khai báo và cô lập

Mọi dependency khai báo trong `pom.xml`/`build.gradle` với version cố định, build không dựa vào thứ "có sẵn trên máy". Với Java gần như mặc định nhờ Maven/Gradle, nhưng vẫn lọt ở: công cụ hệ thống dùng lúc chạy (`curl`, font, ImageMagick) không có trong image; version động (`LATEST`, `+` trong Gradle) làm build hôm nay khác hôm qua (dùng wrapper và lock file); JDK "cái nào có trên server" thay vì ghi rõ trong image (`eclipse-temurin:21-jre`). Container image là cách cô lập triệt để nhất.

## III. Config: lưu trong môi trường

**Config** là mọi thứ khác nhau giữa các lần deploy: URL database, thông tin đăng nhập dịch vụ ngoài, hostname, feature flag theo môi trường. Không phải config: wiring nội bộ không đổi giữa môi trường (bean nào inject vào đâu, route nào map vào controller nào).

Phép thử của 12factor.net: **có thể mở mã nguồn repo ngay bây giờ mà không lộ thông tin đăng nhập nào không?**

12factor.net phản đối hai cách làm: hằng số trong code, và gom config thành các "môi trường" có tên (`dev`, `test`, `prod`) vì mỗi deploy mới (staging-2, máy của một dev, môi trường demo cho khách) lại cần thêm một nhóm, và các tổ hợp nhanh chóng khó quản lý. Mỗi biến cấu hình nên độc lập và được đặt cho từng deploy.

Spring Boot hợp với điều này nhờ relaxed binding: `spring.datasource.url` đọc được từ biến môi trường `SPRING_DATASOURCE_URL`, `app.payment.timeout` từ `APP_PAYMENT_TIMEOUT`.

```yaml
# application.yml: giá trị mặc định an toàn cho local, production ghi đè bằng env
spring:
  datasource:
    url: ${DATABASE_URL:jdbc:postgresql://localhost:5432/booking}
    username: ${DATABASE_USER:booking}
    password: ${DATABASE_PASSWORD:}
app:
  payment:
    timeout: ${PAYMENT_TIMEOUT:5s}
```

```java
// Gom config vào record, kiểm tra lúc khởi động: thiếu là không start
@Validated
@ConfigurationProperties("app.payment")
record PaymentProperties(@NotNull URI baseUrl, @NotNull Duration timeout, @NotBlank String secretKey) {}
```

:::pitfall[Profile `application-prod.yml` chứa URL và mật khẩu production nằm trong repo]{level=mid}
Profile theo môi trường kéo theo hai vấn đề. Mật khẩu production nằm trong Git là ai đọc được repo cũng có, và xoá đi thì vẫn còn trong lịch sử commit. Image còn bị gắn với môi trường: muốn thêm staging-2 phải thêm file và build lại. Giữ profile cho những khác biệt về **hành vi** (bật tắt một nhóm bean) nếu thật cần; giá trị khác nhau theo deploy đưa qua biến môi trường, ConfigMap, Secret; mật khẩu đưa qua secret manager. Thêm một bước quét secret (gitleaks, GitHub secret scanning) vào CI.
:::

:::tradeoff[Biến môi trường hay secret manager cho thông tin nhạy cảm]{level=senior}
- **Biến môi trường** (12-factor nguyên bản): đơn giản, mọi ngôn ngữ đọc được, không bị commit nhầm. Nhược: lộ qua `/proc/<pid>/environ`, `docker inspect`, `kubectl describe`, endpoint `/actuator/env` nếu mở; được kế thừa bởi mọi process con; và đổi giá trị phải restart.
- **Secret manager** (Vault, AWS Secrets Manager, GCP Secret Manager), mount thành file qua Kubernetes Secret hay CSI driver: có kiểm soát truy cập, audit, xoay vòng tự động, có thể nạp lại không cần restart. Nhược: thêm một phụ thuộc lúc khởi động, cấu hình phức tạp hơn.
- Cách mình làm: config thường qua env/ConfigMap; secret mount thành file (Spring Boot đọc được bằng `spring.config.import=configtree:/run/secrets/`) hoặc lấy từ secret manager. Tinh thần của yếu tố III vẫn giữ: config tách khỏi code và image, chỉ là "môi trường" giờ rộng hơn biến môi trường.
:::

## IV. Backing services: tài nguyên gắn vào

Database, Redis, Kafka, SMTP, S3, API bên thứ ba đều là **backing service**, được trỏ tới qua URL và thông tin đăng nhập trong config. Code không phân biệt dịch vụ do mình tự chạy hay dịch vụ thuê ngoài: đổi PostgreSQL tự host sang RDS chỉ là đổi `DATABASE_URL`, không sửa code.

Hệ quả: ứng dụng phải chịu được việc backing service chậm hoặc mất kết nối (timeout, retry có giới hạn, circuit breaker, health check phân biệt "tôi chết" với "database chết").

## V. Build, release, run: tách hẳn ba giai đoạn

- **Build**: biến code ở một commit thành artifact chạy được (jar, rồi image). Chạy trong CI.
- **Release**: artifact + config của một môi trường = một release, có id không đổi (v42). Mỗi release là bất biến; sửa gì cũng tạo release mới.
- **Run**: chạy process từ một release.

Hệ quả thực tế:

- Image được build **một lần** và đưa qua mọi môi trường (dev → staging → prod). Không build lại cho production: thứ chạy ở production phải đúng là thứ đã test ở staging.
- Tag image theo commit SHA hay version (`booking:a1b2c3`), không deploy bằng tag `latest`, nếu không thì không biết production đang chạy gì và rollback không xác định.
- Rollback = chạy lại release trước (image cũ + config cũ). Kubernetes làm việc này với `kubectl rollout undo`; GitOps (Argo CD, Flux) giữ release dưới dạng commit trong repo cấu hình.

## VI. Processes: không trạng thái, không chia sẻ

Process của ứng dụng không giữ trạng thái cần sống lâu hơn một request. Mọi thứ cần giữ nằm ở backing service. Bộ nhớ và đĩa local chỉ dùng như cache ngắn hạn trong một request (ví dụ xử lý một file upload trước khi đẩy lên S3), không bao giờ giả định request sau sẽ thấy nó, vì request sau gần như chắc chắn tới process khác.

Vi phạm hay gặp trong Spring Boot:

- `HttpSession` lưu trong bộ nhớ Tomcat, rồi dùng sticky session ở load balancer để "chữa". 12factor.net nói rõ sticky session là vi phạm. Dùng token không trạng thái (JWT) hoặc Spring Session với Redis.
- File upload lưu vào `/tmp/uploads` rồi request sau đọc lại.
- Cache local (Caffeine) được coi là nguồn dữ liệu chứ không phải cache: mỗi pod một bản, lệch nhau.
- `@Scheduled` trong ứng dụng web: scale lên 5 pod là job chạy 5 lần.

:::pitfall[`@Scheduled` chạy trên mọi replica khi scale ngang]{level=mid}
Job định kỳ khai báo bằng `@Scheduled` trong ứng dụng web chạy ở **mỗi** process. Scale từ 1 lên 5 pod là báo cáo gửi 5 lần, tiền hoàn 5 lần. Cách xử lý: tách thành process type riêng (một Deployment worker 1 replica, hoặc Kubernetes CronJob), hoặc dùng khoá phân tán cho job (ShedLock dựa trên bảng DB), và quan trọng nhất là làm cho job idempotent vì kể cả có khoá, lease hết hạn vẫn có thể cho hai bản chạy chồng.
:::

## VII. Port binding: tự mở port

Ứng dụng 12-factor **tự chứa** web server và mở port để phục vụ, không cần được deploy vào một web server có sẵn. Spring Boot với Tomcat/Jetty/Netty nhúng là đúng mô hình này (khác hẳn thời WAR deploy vào Tomcat dùng chung). Port đọc từ config (`server.port=${PORT:8080}`), và một ứng dụng có thể trở thành backing service của ứng dụng khác chỉ bằng URL.

Nên tách port cho actuator (`management.server.port=8081`) để health check và metric không mở ra Internet cùng API.

## VIII. Concurrency: scale bằng process

Việc được chia theo **loại process** (`web` nhận HTTP, `worker` xử lý hàng đợi), mỗi loại scale độc lập bằng cách thêm process. Ứng dụng không tự daemon hoá hay ghi file PID; quản lý process giao cho nền tảng. Với Kubernetes: mỗi loại là một Deployment từ **cùng image**, khác lệnh chạy, scale bằng `replicas` hay HPA.

:::tradeoff[Scale bằng thread trong một JVM hay bằng nhiều process]{level=mid}
- **Trong process**: thread pool, virtual thread của Java 21 tận dụng tốt một máy, dùng chung heap và cache, ít overhead. Nhưng có giới hạn của một máy, một JVM chết là mất hết, và GC pause ảnh hưởng mọi request trong process.
- **Nhiều process** (12-factor): scale gần như tuyến tính qua nhiều máy, chịu lỗi tốt, mỗi loại việc scale riêng. Đổi lại: mỗi JVM tốn vài trăm MB, khởi động mất thời gian, cache local bị nhân bản.
- 12-factor không cấm thread: nó nói process là đơn vị để **scale ra**. Thực tế: virtual thread hoặc pool hợp lý bên trong mỗi process, và số process (pod) theo tải. Tách web và worker thành Deployment riêng để việc nặng ở nền không tranh CPU với request người dùng.
:::

## IX. Disposability: khởi động nhanh, tắt êm

Process có thể bị khởi động hoặc dừng bất cứ lúc nào: deploy, scale, node bị thu hồi. Vì vậy:

- **Khởi động nhanh** (vài giây) để scale và deploy nhanh. Với Spring Boot: lazy init có chọn lọc, bớt auto-configuration không dùng, Class Data Sharing (CDS) hoặc CRaC, native image nếu thật cần.
- **Tắt êm khi nhận SIGTERM**: process web ngừng nhận kết nối mới, làm xong request đang chạy rồi thoát. Process worker trả job đang làm về hàng đợi (NACK, không commit offset).
- **Chịu được chết đột ngột**: máy có thể mất điện, process bị `SIGKILL`. Job phải **reentrant**: làm trong transaction hoặc idempotent để chạy lại không sai (xem [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan)).

Ứng dụng thử dưới đây chỉ dùng JDK: đọc config từ môi trường và từ chối khởi động nếu thiếu, mở port theo `PORT`, log JSON ra stdout, và khi nhận SIGTERM thì báo "chưa sẵn sàng", chờ request đang chạy xong rồi mới dừng.

```java
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class App {

    /** Mọi config lấy từ môi trường và được kiểm tra một lần lúc khởi động. */
    record Config(int port, URI databaseUrl, Duration shutdownGrace) {
        static Config fromEnv(Map<String, String> env) {
            List<String> errors = new ArrayList<>();
            int port = 8080;
            try { port = Integer.parseInt(env.getOrDefault("PORT", "8080")); }
            catch (NumberFormatException e) { errors.add("PORT must be a number"); }
            String db = env.get("DATABASE_URL");
            if (db == null || db.isBlank()) errors.add("DATABASE_URL is required");
            Duration grace = Duration.parse(env.getOrDefault("SHUTDOWN_GRACE", "PT20S"));
            if (!errors.isEmpty()) throw new IllegalStateException("Invalid config: " + errors);
            return new Config(port, URI.create(db), grace);
        }

        @Override public String toString() {          // không bao giờ log mật khẩu
            return "Config[port=" + port + ", db=" + databaseUrl.getHost() + ", grace=" + shutdownGrace + "]";
        }
    }

    public static void main(String[] args) throws Exception {
        Config config = Config.fromEnv(System.getenv());
        log("starting " + config);

        AtomicBoolean ready = new AtomicBoolean(false);
        HttpServer server = HttpServer.create(new InetSocketAddress(config.port()), 0);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/ready", ex -> {
            ex.sendResponseHeaders(ready.get() ? 200 : 503, -1);
            ex.close();
        });
        server.createContext("/work", ex -> {          // giả lập request mất 2 giây
            try { Thread.sleep(2000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            byte[] body = "done\n".getBytes();
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
        ready.set(true);
        log("listening on :" + config.port());

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            log("SIGTERM received, failing readiness and draining");
            ready.set(false);
            // stop(n): không nhận exchange mới, chờ tối đa n giây cho exchange đang chạy
            server.stop((int) config.shutdownGrace().toSeconds());
            log("stopped cleanly");
        }));
    }

    static void log(String msg) {                       // log là dòng sự kiện trên stdout
        System.out.println("{\"ts\":\"" + Instant.now() + "\",\"msg\":\"" + msg + "\"}");
    }
}
```

Chạy thử: thiếu config thì dừng ngay với một lỗi gom đủ mọi vấn đề:

```text
$ PORT=abc java App.java
Exception in thread "main" java.lang.IllegalStateException: Invalid config: [PORT must be a number, DATABASE_URL is required]
```

Có config, gửi một request `/work` (mất 2 giây) rồi `kill -TERM` sau 0,3 giây:

```text
{"ts":"...33.521Z","msg":"starting Config[port=18081, db=db.internal, grace=PT5S]"}
{"ts":"...33.543Z","msg":"listening on :18081"}
{"ts":"...35.195Z","msg":"SIGTERM received, failing readiness and draining"}
{"ts":"...36.976Z","msg":"stopped cleanly"}
work: done
```

Request đang chạy vẫn nhận `done`, process thoát sau khi nó xong, và mật khẩu trong `DATABASE_URL` không xuất hiện trong log.

Với Spring Boot, phần lớn đã có sẵn: từ Spring Boot 3.4 graceful shutdown **bật mặc định** cho web server nhúng (trước đó phải đặt `server.shutdown=graceful`), thời gian chờ mỗi phase là `spring.lifecycle.timeout-per-shutdown-phase` (mặc định 30s). Phần còn lại nằm ở cách chạy container và Kubernetes.

:::pitfall[ENTRYPOINT dạng shell làm JVM không nhận được SIGTERM]{level=mid}
Với `ENTRYPOINT java -jar app.jar` (dạng shell), PID 1 trong container là `/bin/sh -c`, và shell không chuyển SIGTERM cho JVM. Kubernetes gửi SIGTERM, không có gì xảy ra, hết `terminationGracePeriodSeconds` (mặc định 30 giây) thì SIGKILL: request đang chạy bị cắt, shutdown hook không chạy, span và log cuối cùng mất. Dùng dạng exec `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`, hoặc nếu cần script thì kết thúc bằng `exec java ...`. Kiểm tra: `docker stop` một container phải dừng trong vài giây chứ không phải đúng 10 giây (thời gian chờ mặc định của Docker trước khi SIGKILL).
:::

:::pitfall[Pod nhận SIGTERM trước khi được gỡ khỏi load balancer nên vẫn bị gửi request mới]{level=senior}
Khi xoá pod, Kubernetes gửi SIGTERM và gỡ pod khỏi Endpoints **song song**; kube-proxy, ingress và load balancer cần vài giây để cập nhật. Nếu ứng dụng đóng listener ngay khi nhận SIGTERM, các request vẫn đang được định tuyến tới sẽ nhận lỗi kết nối. Cách hay dùng: `preStop` hook ngủ vài giây (`sleep 5`, hoặc `lifecycle.preStop.sleep` từ Kubernetes 1.30) trước khi SIGTERM tới ứng dụng, readiness chuyển sang lỗi ngay khi bắt đầu tắt, và `terminationGracePeriodSeconds` lớn hơn tổng thời gian preStop cộng thời gian drain của Spring.
:::

## X. Dev/prod parity: dev giống production

12factor.net chỉ ra ba khoảng cách giữa dev và production: **thời gian** (code viết hôm nay, vài tuần sau mới lên production), **con người** (dev viết, ops deploy) và **công cụ** (dev dùng H2/SQLite, production dùng PostgreSQL). Mục tiêu là thu hẹp cả ba: deploy liên tục nhiều lần mỗi ngày, người viết code tham gia deploy và theo dõi, và dùng cùng loại backing service ở mọi nơi.

Khoảng cách công cụ gây bug khó chịu nhất: test pass trên H2, production lỗi vì khác cú pháp, hành vi lock, kiểu dữ liệu.

:::tradeoff[Test với H2 trong bộ nhớ hay Testcontainers với đúng database production]{level=mid}
- **H2/HSQLDB**: khởi động trong mili giây, không cần Docker, test chạy nhanh. Nhưng chế độ tương thích PostgreSQL chỉ là gần đúng: không có `jsonb`, `SKIP LOCKED`, partial index, hành vi isolation khác; migration Flyway viết cho PostgreSQL phải có bản riêng. Test xanh không chứng minh được gì về production.
- **Testcontainers** (PostgreSQL, Kafka, Redis thật trong Docker): đúng version, đúng hành vi; Spring Boot 3.1+ có `@ServiceConnection` nên cấu hình gần như bằng không. Đổi lại: cần Docker trong CI, mỗi lần khởi động container mất vài giây (dùng chung container cho cả suite, hoặc reusable container khi dev).
- Mình dùng Testcontainers cho mọi test chạm database và broker, và Docker Compose (Spring Boot 3.1+ tự chạy `compose.yaml` khi dev) để máy dev chạy đúng version như production.
:::

## XI. Logs: dòng sự kiện ra stdout

Ứng dụng không quản lý file log: không tự ghi file, không tự xoay vòng. Nó ghi từng sự kiện ra **stdout** theo dòng, và môi trường chạy (Docker, Kubernetes, agent như Fluent Bit, Vector, OTel Collector) thu, gắn metadata, chuyển tới kho log.

Trong Spring Boot: mặc định Logback đã log ra console, chỉ cần **không** cấu hình `logging.file.name` trong container. Nên log dạng JSON có cấu trúc (Spring Boot 3.4 có sẵn `logging.structured.format.console=ecs` hoặc `logstash`) kèm trace id, để kho log lọc được theo field thay vì regex.

:::pitfall[Ghi log ra file bên trong container]{level=junior}
Log ghi vào `/var/log/app.log` trong container nằm trên filesystem tạm của container: `kubectl logs` không thấy, container bị xoá là log mất, và file lớn dần có thể làm đầy đĩa node khiến pod bị evict. Ghi ra stdout/stderr và để nền tảng thu; nếu bắt buộc ghi file (thư viện cũ), mount một volume và chạy sidecar đọc file đó.
:::

Tinh thần này (ứng dụng chỉ phát sự kiện, không quyết định chúng đi đâu) nay áp dụng cho cả metric và trace qua OpenTelemetry, xem [Distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry).

## XII. Admin processes: việc quản trị chạy một lần

Migration database, script sửa dữ liệu, console REPL chạy như **process chạy một lần**, trong cùng môi trường với process thường: cùng release (cùng image, cùng code), cùng config. Code quản trị nằm cùng repo và được deploy cùng ứng dụng để không lệch version.

Với Kubernetes: một Job (hoặc init container, hoặc hook của Helm/Argo CD) chạy từ cùng image với lệnh khác. Không SSH vào pod production để chạy SQL bằng tay: không có review, không có lịch sử, không lặp lại được.

:::tradeoff[Chạy migration lúc ứng dụng khởi động hay thành một Job riêng]{level=senior}
- **Lúc khởi động** (mặc định của Spring Boot với Flyway/Liquibase trên classpath): đơn giản, không quên được. Flyway giữ khoá trên database nên nhiều pod khởi động cùng lúc không chạy migration hai lần, nhưng các pod còn lại đứng chờ; migration dài (thêm index trên bảng lớn) làm pod quá thời gian startup probe và bị restart vòng lặp; và tài khoản DB của ứng dụng phải có quyền DDL.
- **Job riêng trước khi rollout** (Kubernetes Job, hook pre-upgrade của Helm, bước trong pipeline): migration chạy một lần với tài khoản có quyền DDL, ứng dụng chỉ cần quyền DML, lỗi migration thì dừng rollout trước khi có pod mới. Đổi lại: thêm một bước trong pipeline, và phải đảm bảo thứ tự Job → Deployment.
- Dù chọn cách nào, migration phải tương thích ngược với version đang chạy (expand → migrate → contract), vì trong lúc rolling update có cả pod cũ và mới cùng chạy trên schema mới.
:::

## Những gì 12-factor không nói, hoặc đã cần hiểu lại

- Viết năm 2011 cho PaaS kiểu Heroku. Ngày nay Kubernetes gánh phần lớn yếu tố V, VI, VIII, IX, XI ở tầng nền tảng, nhưng ứng dụng vẫn phải được viết đúng (config ngoài, không trạng thái, xử lý SIGTERM).
- "Biến môi trường" nên hiểu là "do môi trường cung cấp": ConfigMap, Secret mount thành file, secret manager. "Logs" mở rộng thành telemetry: log có cấu trúc, metric, trace.
- Còn thiếu: health check, bảo mật giữa service, API contract, chịu lỗi khi backing service chậm. "Beyond the Twelve-Factor App" (Kevin Hoffman, 2016) bổ sung API first, telemetry, authentication and authorization.
- Tháng 11/2024 Heroku mở mã nguồn 12-factor cho cộng đồng cập nhật; các chủ đề được bàn nhiều nhất là logging, telemetry và định danh ứng dụng.

## Bài tập

### Bài 1: Chấm điểm một ứng dụng

Đề: một service Spring Boot có các đặc điểm sau. Chỉ ra yếu tố bị vi phạm và cách sửa. (a) `application-prod.yml` trong repo chứa mật khẩu DB. (b) CI build jar cho staging, sau khi test xong thì build lại jar cho production. (c) Session đăng nhập lưu trong `HttpSession`, load balancer bật sticky session. (d) Log ghi vào `/app/logs/app.log`. (e) Job đối soát `@Scheduled(cron = "0 0 2 * * *")` trong cùng ứng dụng, chạy 4 replica. (f) Migration chạy bằng cách dev SSH vào server và chạy `psql -f`. (g) Test dùng H2, production dùng PostgreSQL 16. (h) `Dockerfile` có `ENTRYPOINT java -jar app.jar`.

Giải:

| | Yếu tố | Sửa |
| --- | --- | --- |
| a | III Config | Bỏ khỏi repo, đổi mật khẩu (đã lộ trong lịch sử Git), đưa vào Secret/secret manager, thêm quét secret trong CI |
| b | V Build, release, run | Build image một lần, tag bằng commit SHA, promote cùng image từ staging lên production |
| c | VI Processes | Spring Session với Redis hoặc token không trạng thái; tắt sticky session |
| d | XI Logs | Log ra stdout dạng JSON, để nền tảng thu |
| e | VI/VIII | Tách thành CronJob hoặc worker 1 replica, hoặc ShedLock; job phải idempotent |
| f | XII Admin processes | Flyway trong repo, chạy bằng Kubernetes Job từ cùng image trước khi rollout |
| g | X Dev/prod parity | Testcontainers PostgreSQL 16 |
| h | IX Disposability | `ENTRYPOINT ["java", "-jar", "/app/app.jar"]` để JVM nhận SIGTERM |

### Bài 2: Cấu hình tắt êm trên Kubernetes

Đề: service xử lý request tối đa khoảng 10 giây. Mỗi lần deploy, client thấy vài chục lỗi 502 và "connection reset". Viết cấu hình Spring Boot và Kubernetes để deploy không lỗi.

Giải:

```yaml
# application.yml
server:
  shutdown: graceful              # mặc định từ Spring Boot 3.4, ghi rõ cho bản cũ
spring:
  lifecycle:
    timeout-per-shutdown-phase: 20s
management:
  endpoint:
    health:
      probes:
        enabled: true             # /actuator/health/liveness và /readiness
```

```yaml
# deployment.yaml (trích)
spec:
  template:
    spec:
      terminationGracePeriodSeconds: 40     # > preStop (5) + drain (20) + dư
      containers:
        - name: booking
          image: registry.example.com/booking:a1b2c3
          readinessProbe:
            httpGet: { path: /actuator/health/readiness, port: 8081 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /actuator/health/liveness, port: 8081 }
            periodSeconds: 10
          lifecycle:
            preStop:
              sleep: { seconds: 5 }          # Kubernetes 1.30+; bản cũ: exec ["sleep", "5"] (cần sleep trong image)
```

Giải thích: `preStop` cho ingress và kube-proxy vài giây để gỡ pod khỏi danh sách trước khi ứng dụng đóng listener; sau đó Spring nhận SIGTERM, readiness chuyển sang `REFUSING_TRAFFIC`, web server ngừng nhận kết nối mới và chờ tối đa 20 giây cho request đang chạy (gấp đôi thời gian request dài nhất); `terminationGracePeriodSeconds` bao trọn cả hai cộng phần dư cho đóng connection pool, flush log và span. Kèm `ENTRYPOINT` dạng exec và `maxUnavailable: 0` trong chiến lược rolling update. Mình chưa chạy cấu hình Kubernetes này; phần graceful shutdown của JVM đã thử ở mục IX.

## Câu hỏi phỏng vấn

### Junior

:::interview[12-Factor App là gì, vì sao còn quan trọng?]{level=junior}
Là 12 nguyên tắc viết ứng dụng chạy tốt trên nền tảng cloud, do Heroku đúc kết năm 2011. Nó còn quan trọng vì Docker và Kubernetes giả định ứng dụng tuân theo phần lớn các nguyên tắc đó: config ngoài image, process không trạng thái scale ngang được, log ra stdout, tắt êm khi nhận SIGTERM. Ứng dụng vi phạm thì chạy được trên Kubernetes nhưng khó scale, khó deploy không lỗi.
:::

:::interview[Vì sao không nên ghi log ra file trong container?]{level=junior}
Filesystem của container là tạm: container bị xoá là log mất, `kubectl logs` không đọc được file, và file lớn dần làm đầy đĩa node. Ứng dụng nên ghi sự kiện ra stdout, nền tảng thu và chuyển tới kho log; ứng dụng không cần biết log đi đâu.
:::

### Mid

:::interview[Config theo 12-factor nghĩa là gì? Spring profile có vi phạm không?]{level=mid}
Config là những gì khác nhau giữa các deploy (URL, thông tin đăng nhập, hostname) và phải nằm ngoài code, đưa vào qua môi trường; phép thử là mở mã nguồn repo ngay mà không lộ secret. Profile chứa giá trị theo môi trường (`application-prod.yml` có URL, mật khẩu) là vi phạm: secret vào Git, image gắn với môi trường, thêm môi trường phải thêm file. Profile cho khác biệt về hành vi thì chấp nhận được; giá trị đi qua env, ConfigMap, Secret.
:::

:::interview[Process không trạng thái nghĩa là gì trong một ứng dụng Spring Boot?]{level=mid}
Không có gì cần sống lâu hơn một request nằm trong bộ nhớ hay đĩa của process: session ở Redis hoặc token, file upload lên object storage, dữ liệu ở database. Như vậy request nào tới pod nào cũng được, scale và restart không làm mất gì, không cần sticky session. Cache local được phép nhưng chỉ là cache, mất đi không sai dữ liệu.
:::

:::interview[Build, release, run khác nhau thế nào và vì sao phải tách?]{level=mid}
Build biến code thành artifact (image), release là artifact cộng config của một môi trường với id bất biến, run là chạy process từ release. Tách ra để image được build một lần và promote qua các môi trường (thứ chạy ở production đúng là thứ đã test), rollback chỉ là chạy release trước, và không ai sửa code trên server. Vì vậy tag image bằng commit SHA, không dùng `latest`.
:::

:::interview[Một service gọi Redis bị chậm làm mọi request treo. Yếu tố "backing service" gợi ý gì?]{level=mid}
Backing service là tài nguyên gắn vào qua config và có thể chậm, chết hay bị thay bất cứ lúc nào, nên ứng dụng phải coi đó là chuyện bình thường: timeout ngắn cho mọi lời gọi, retry có giới hạn, circuit breaker, fallback nếu Redis chỉ là cache. Health check cũng phải phân biệt: Redis chết không có nghĩa là process chết, nên không đưa nó vào liveness, nếu không Kubernetes sẽ restart hàng loạt pod khoẻ.
:::

### Senior

:::interview[Làm sao để deploy một service Spring Boot trên Kubernetes không làm rơi request nào?]{level=senior}
Ứng dụng phải nhận được SIGTERM (`ENTRYPOINT` dạng exec), có graceful shutdown (mặc định từ Boot 3.4) với timeout lớn hơn request dài nhất, readiness probe chuyển lỗi khi bắt đầu tắt. Kubernetes cần `preStop` sleep vài giây để load balancer gỡ pod trước khi ứng dụng đóng listener, `terminationGracePeriodSeconds` lớn hơn preStop cộng thời gian drain, rolling update với `maxUnavailable: 0` và readiness đúng nghĩa để pod mới chỉ nhận traffic khi sẵn sàng. Worker thì không commit offset hay ack cho tới khi xong, và job idempotent để chạy lại an toàn.
:::

:::interview[Migration database nên chạy ở đâu khi có nhiều replica và rolling update?]{level=senior}
Mình thích chạy thành Job riêng từ cùng image trước khi rollout, với tài khoản có quyền DDL, để lỗi migration chặn rollout và ứng dụng chỉ cần quyền DML. Chạy lúc khởi động đơn giản và Flyway có khoá nên không chạy hai lần, nhưng migration dài làm pod trượt startup probe. Quan trọng hơn chỗ chạy là migration phải tương thích ngược theo expand/contract, vì trong lúc rolling update pod cũ và mới cùng chạy trên schema mới.
:::

:::interview[Theo bạn, phần nào của 12-factor đã lỗi thời hoặc thiếu?]{level=senior}
Tinh thần vẫn đúng, nhưng vài chỗ cần hiểu rộng ra: config không chỉ là biến môi trường mà gồm Secret mount thành file và secret manager có xoay vòng; log mở rộng thành telemetry có cấu trúc gồm cả metric và trace. Còn thiếu: health check, bảo mật giữa các service, API contract, khả năng chịu lỗi khi backing service chậm. Kubernetes cũng đã gánh phần quản lý process, nên trách nhiệm của ứng dụng tập trung vào không trạng thái, config ngoài và xử lý vòng đời đúng.
:::

:::interview[Bạn thêm `@Scheduled` vào một service đang chạy 6 replica. Bạn sẽ hỏi gì khi review?]{level=senior}
Job sẽ chạy 6 lần, có chấp nhận được không? Nếu không, tách thành CronJob hoặc worker một replica, hoặc dùng khoá phân tán như ShedLock. Job có idempotent không, vì kể cả có khoá thì lease hết hạn hay retry vẫn có thể chạy chồng. Job chạy lâu có chặn graceful shutdown không, và nếu pod bị kill giữa chừng thì lần sau có chạy tiếp đúng không. Cuối cùng là có metric và cảnh báo khi job không chạy hoặc lỗi.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| twelve-factor app | /twelv ˈfæktə æp/ | ứng dụng theo 12 nguyên tắc | "Our services follow the twelve-factor model, so the same image runs everywhere." |
| externalized configuration | /ɪkˈstɜːnəlaɪzd kənˌfɪɡəˈreɪʃn/ | config tách khỏi code | "With externalized configuration we promote one image from staging to prod." |
| backing service | /ˈbækɪŋ ˈsɜːvɪs/ | dịch vụ phụ trợ gắn vào | "Swapping the database is just a change of the backing service URL." |
| immutable release | /ɪˈmjuːtəbl rɪˈliːs/ | release không đổi | "Every release is immutable and tagged with the commit SHA." |
| stateless process | /ˈsteɪtləs ˈprəʊses/ | process không giữ trạng thái | "Because the processes are stateless, any pod can serve any request." |
| sticky session | /ˈstɪki ˈseʃn/ | gắn người dùng vào một server | "Sticky sessions hide state problems until a pod dies." |
| disposability | /dɪˌspəʊzəˈbɪləti/ | có thể khởi động và dừng bất cứ lúc nào | "Disposability means a pod can be killed at any moment without losing work." |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | tắt êm | "On SIGTERM we stop accepting traffic and drain in-flight requests." |
| dev/prod parity | /dev prɒd ˈpærəti/ | dev giống production | "Testcontainers gives us dev/prod parity for the database." |
| one-off process | /ˌwʌn ˈɒf ˈprəʊses/ | process chạy một lần | "Migrations run as a one-off Kubernetes Job from the same image." |

## Tham khảo

- [The Twelve-Factor App](https://12factor.net/) (đặc biệt [III. Config](https://12factor.net/config), [VI. Processes](https://12factor.net/processes), [IX. Disposability](https://12factor.net/disposability), [XII. Admin processes](https://12factor.net/admin-processes))
- [Twelve-Factor App Methodology is now Open Source](https://12factor.net/blog/open-source-announcement)
- [Spring Boot: Graceful shutdown](https://docs.spring.io/spring-boot/3.4/reference/web/graceful-shutdown.html)
- [Kubernetes: Pod lifecycle, termination of pods](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination)

---

*Ghi chép dựa trên 12factor.net và kinh nghiệm thực tế, viết lại theo cách hiểu của mình.*
