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

Team này scale từ 2 lên 20 pod trong một phút và rollback trong 30 giây; team kia build lại jar cho từng môi trường và sợ mất session mỗi lần scale. Khác biệt nằm ở cách viết ứng dụng, không ở công cụ. Bài này đi qua 12 yếu tố với Java 21 + Spring Boot 3 + Docker + Kubernetes, kèm một ứng dụng thuần JDK (đã chạy với JDK 21) thử config và graceful shutdown.

:::summary
- Config nằm ngoài code và image; phép thử: mở mã nguồn repo ngay mà không lộ secret.
- Build image **một lần**, tag bằng commit SHA, promote cùng image qua mọi môi trường.
- Process không trạng thái: session, file ở backing service; sticky session là vi phạm.
- Log ra stdout dạng JSON; migration chạy như process một lần từ cùng image.
- Tắt êm khi SIGTERM: `ENTRYPOINT` dạng exec, `preStop` sleep, grace period đủ dài.
- Bẫy số 1: `@Scheduled` chạy trên **mọi** replica; 5 pod là job chạy 5 lần.

**Hình dung:** như container hàng tiêu chuẩn: đóng gói một lần, cảng nào (môi trường nào) cũng bốc dỡ được, chỉ khác tờ khai (config).
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  A["Một codebase"] --> B["Build image một lần"]
  B --> C["Release = image + config"]
  E["Config từ môi trường"] --> C
  C --> D["Process không trạng thái"]
  F["Backing service qua URL"] --> D
  D --> G["Scale bằng process"]
  D --> H["Tắt êm khi SIGTERM"]
  D --> I["Log ra stdout"]
  C --> J["Admin: chạy một lần"]
```

::::sheet
### 12-Factor App là gì
12 nguyên tắc do kỹ sư **Heroku** viết năm 2011, nay vẫn là nền của Docker và Kubernetes: một image chạy ở mọi môi trường, scale bằng thêm process.

- Codebase, dependency, **config**, backing service
- Build/release/run, **process**, port binding, concurrency
- **Disposability**, dev/prod parity, log
- Admin process chạy một lần

### Config trong môi trường
**Config** là thứ khác nhau giữa các deploy: URL database, mật khẩu, hostname. Phép thử: mở mã nguồn repo ngay mà không lộ secret.

```yaml
spring:
  datasource:
    url: ${DATABASE_URL:<mặc định cho local>}
    password: ${DATABASE_PASSWORD:}
# SPRING_DATASOURCE_URL ghi đè nhờ relaxed binding
```

### Build một lần, promote mọi nơi
Build tạo image, **release** = image + config với id bất biến, run chạy process từ release. Thứ chạy ở prod đúng là thứ đã test.

```mermaid
flowchart TD
  A["Commit"] --> B["Build image một lần"]
  B --> C["Tag bằng commit SHA"]
  C --> D["Release = image + config"]
  D --> E["dev, staging, prod"]
  E -.->|rollback| F["Chạy lại release trước"]
```

### Process không trạng thái
Mọi thứ sống lâu hơn một request nằm ở **backing service**: request sau gần như chắc chắn tới process khác.

| Vi phạm | Sửa |
| --- | --- |
| `HttpSession` + sticky session | JWT hoặc Spring Session Redis |
| File trong `/tmp/uploads` | Đẩy lên S3 |
| `@Scheduled` trong app web | CronJob, ShedLock, job idempotent |

### Tắt êm trên Kubernetes
Process bị dừng bất cứ lúc nào, nên phải khởi động nhanh và **tắt êm khi nhận SIGTERM**: ngừng nhận mới, làm xong request đang chạy.

- `ENTRYPOINT` dạng exec để JVM nhận SIGTERM
- `preStop` ngủ vài giây chờ gỡ khỏi load balancer
- Readiness báo lỗi ngay khi bắt đầu tắt
- Grace period > preStop + thời gian drain

### Ghi nhớ
- Log ra stdout dạng JSON, không ghi file trong container.
- Migration chạy như process một lần, cùng image, expand/contract.
- Dev/prod parity: Testcontainers thay H2.
- Biến môi trường dễ lộ; secret manager an toàn hơn, thêm phụ thuộc.
### Điểm phỏng vấn
- Spring profile có vi phạm không? → Có, nếu chứa URL và mật khẩu theo môi trường.
- Deploy không rơi request? → Exec entrypoint, preStop, readiness, graceful shutdown.
- `@Scheduled` trên 6 replica? → Chạy 6 lần: tách CronJob hoặc khoá, idempotent.
### Lỗi thường gặp
- `application-prod.yml` chứa mật khẩu production nằm trong Git.
- Tag image `latest`: không biết prod chạy gì, rollback không xác định.
- `ENTRYPOINT java -jar` dạng shell: hết 30 giây thì bị SIGKILL.
::::

## Tổng quan

**Ý chính:** 12 nguyên tắc của Heroku (2011), vẫn là nền của Docker và Kubernetes.

| # | Yếu tố | Một câu |
| --- | --- | --- |
| I | Codebase | Một repo, nhiều deploy |
| II | Dependencies | Khai báo, cô lập tường minh |
| III | Config | Lưu trong môi trường |
| IV | Backing services | Tài nguyên gắn vào |
| V | Build, release, run | Tách hẳn build và run |
| VI | Processes | Không trạng thái |
| VII | Port binding | Tự mở port |
| VIII | Concurrency | Scale bằng process |
| IX | Disposability | Khởi động nhanh, tắt êm |
| X | Dev/prod parity | Dev giống production |
| XI | Logs | Dòng sự kiện |
| XII | Admin processes | Chạy một lần |

::::deep[Nguồn gốc 12-factor và câu đầy đủ]
Bản đầy đủ: một codebase trong version control, nhiều lần deploy; khai báo và cô lập dependency tường minh; coi dịch vụ phụ trợ là tài nguyên gắn vào; chạy ứng dụng như một hay nhiều process không trạng thái; cung cấp dịch vụ qua port binding; scale ra bằng mô hình process; giữ dev, staging, production giống nhau nhất có thể; coi log là dòng sự kiện; chạy việc quản trị như process chạy một lần.

Do Adam Wiggins và các kỹ sư Heroku viết năm 2011, đúc kết từ việc vận hành hàng trăm nghìn ứng dụng. Một container image chạy được ở mọi môi trường chính là một ứng dụng 12-factor.
::::

## I. Codebase: một codebase, nhiều deploy

**Ý chính:** một ứng dụng = một repo (hoặc một thư mục rõ ràng trong monorepo); staging, production, máy dev là các **deploy** của nó.

Code dùng chung thì tách thành thư viện có version, không copy. Nhiều repo luôn deploy cùng lúc là distributed monolith.

::::deep[Deploy và dấu hiệu vi phạm]
Các deploy có thể ở commit khác nhau. Dấu hiệu vi phạm: nhiều repo cùng là "một ứng dụng" và luôn phải deploy cùng lúc.
::::

## II. Dependencies: khai báo và cô lập

**Ý chính:** khai báo mọi dependency trong `pom.xml`/`build.gradle` với version cố định, không dựa vào thứ "có sẵn trên máy".

| Chỗ hay lọt | Sửa |
| --- | --- |
| Công cụ hệ thống lúc chạy (`curl`, font, ImageMagick) | Đưa vào image |
| Version động (`LATEST`, `+` trong Gradle) | Wrapper và lock file |
| JDK "cái nào có trên server" | Ghi rõ trong image (`eclipse-temurin:21-jre`) |

::::deep[Vì sao Maven/Gradle chưa đủ]
Maven/Gradle gần như làm sẵn, nhưng vẫn lọt ở ba chỗ trên; version động làm build hôm nay khác hôm qua. Container image là cách cô lập triệt để nhất.
::::

## III. Config: lưu trong môi trường

**Ý chính:** thứ khác nhau giữa các deploy (URL database, mật khẩu, hostname) phải đến từ môi trường. Phép thử: **mở mã nguồn repo ngay bây giờ có lộ thông tin đăng nhập nào không?**

Spring Boot hợp nhờ **relaxed binding**: `spring.datasource.url` đọc từ `SPRING_DATASOURCE_URL`, `app.payment.timeout` từ `APP_PAYMENT_TIMEOUT`.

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
Mật khẩu nằm mãi trong lịch sử Git; giá trị theo deploy đi qua env, ConfigMap, Secret.
:::

::::deep[Config theo môi trường có tên, profile và secret]
- Config còn gồm feature flag theo môi trường. Không phải config: wiring nội bộ không đổi giữa môi trường (bean nào inject vào đâu, route nào map vào controller nào).
- 12factor.net phản đối hai cách: hằng số trong code, và gom config thành "môi trường" có tên (`dev`, `test`, `prod`). Mỗi deploy mới (staging-2, máy một dev, môi trường demo) lại cần thêm một nhóm, tổ hợp nhanh chóng khó quản lý; mỗi biến nên độc lập và đặt cho từng deploy.
- Thứ tự ưu tiên giữa các nguồn cấu hình, `@ConfigurationProperties` và profile: [Spring Boot từ bên trong](/posts/spring-boot-auto-configuration-va-vong-doi).
- Image bị gắn với môi trường. Mật khẩu trong Git: ai đọc được repo cũng có, xoá đi vẫn còn trong lịch sử commit. Thêm staging-2 là thêm file và build lại.
- Profile chỉ cho khác biệt về **hành vi** (bật tắt một nhóm bean) nếu thật cần; mật khẩu qua secret manager; thêm bước quét secret (gitleaks, GitHub secret scanning) vào CI.
- Nguyên tắc còn lại với secret ([Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so)): quét secret trong CI; lỡ commit thì xoay khoá trước rồi mới dọn lịch sử Git; xoay vòng không downtime bằng cách chấp nhận khoá cũ và mới song song; che secret trong log.
::::

::::deep[Biến môi trường hay secret manager cho secret]
:::tradeoff[Biến môi trường hay secret manager cho thông tin nhạy cảm]{level=senior}
- **Biến môi trường** (12-factor nguyên bản): đơn giản, mọi ngôn ngữ đọc được, không bị commit nhầm. Nhược: lộ qua `/proc/<pid>/environ`, `docker inspect`, `kubectl describe`, endpoint `/actuator/env` nếu mở; mọi process con kế thừa; đổi giá trị phải restart.
- **Secret manager** (Vault, AWS Secrets Manager, GCP Secret Manager), mount thành file qua Kubernetes Secret hay CSI driver: kiểm soát truy cập, audit, xoay vòng tự động, nạp lại không cần restart. Nhược: thêm một phụ thuộc lúc khởi động, cấu hình phức tạp hơn.
- Cách mình làm: config thường qua env/ConfigMap; secret mount thành file (Spring Boot đọc bằng `spring.config.import=configtree:/run/secrets/`) hoặc lấy từ secret manager. Tinh thần yếu tố III vẫn giữ: config tách khỏi code và image, chỉ là "môi trường" giờ rộng hơn biến môi trường.
:::
::::

## IV. Backing services: tài nguyên gắn vào

**Ý chính:** database, Redis, Kafka, S3 đều trỏ tới qua URL trong config; sang RDS chỉ là đổi `DATABASE_URL`.

::::deep[Backing service hứa gì khi chính nó hỏng]
Backing service gồm cả SMTP và API bên thứ ba; ví dụ đổi PostgreSQL tự host sang RDS không sửa code.

Ứng dụng phải chịu được backing service chậm hoặc mất kết nối: timeout, retry có giới hạn, circuit breaker, health check phân biệt "tôi chết" với "database chết".

Circuit breaker là ngắt gọi tạm thời khi bên kia lỗi liên tục. Cũng phải biết backing service hứa gì khi hỏng: Redis replication bất đồng bộ, master trả "OK" rồi chết trước khi replica nhận lệnh thì sau failover write đó mất. RDB hay AOF, Sentinel hay Cluster mất bao nhiêu dữ liệu: [Redis: persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster).
::::

## V. Build, release, run: tách hẳn ba giai đoạn

**Ý chính:** build image **một lần**, promote qua mọi môi trường: production chạy đúng thứ đã test.

| Giai đoạn | Làm gì |
| --- | --- |
| **Build** | Commit thành jar, rồi image (CI) |
| **Release** | Artifact + config, id bất biến (v42) |
| **Run** | Chạy process từ một release |

Tag image theo commit SHA (`booking:a1b2c3`), không dùng `latest`; rollback = chạy lại release trước.

::::deep[Hệ quả của build một lần]
- dev → staging → prod dùng cùng image, không build lại. Build chạy trong CI; sửa gì cũng tạo release mới.
- Dùng `latest` thì không biết production chạy gì và rollback không xác định.
- Tag theo commit SHA hay version. Rollback chạy lại image cũ + config cũ: `kubectl rollout undo`, hoặc GitOps (Argo CD, Flux); GitOps giữ release dưới dạng commit trong repo cấu hình.
- Pipeline GitHub Actions làm đúng ba giai đoạn (build image một lần từ `main`, promote cùng digest qua staging lên production, rollback bằng digest cũ): [CI/CD cho backend](/posts/ci-cd-pipeline-cho-backend).
::::

## VI. Processes: không trạng thái, không chia sẻ

**Ý chính:** thứ sống lâu hơn một request nằm ở backing service; request sau thường tới process khác.

| Vi phạm | Sửa |
| --- | --- |
| `HttpSession` + sticky session | JWT hoặc Spring Session với Redis |
| File upload vào `/tmp/uploads` | Đẩy lên S3 |
| Cache local (Caffeine) làm nguồn dữ liệu | Mỗi pod một bản, lệch nhau |

:::pitfall[`@Scheduled` chạy trên mọi replica khi scale ngang]{level=mid}
Scale từ 1 lên 5 pod là báo cáo gửi 5 lần, tiền hoàn 5 lần; tách CronJob hoặc khoá, và job phải idempotent.
:::

::::deep[Trạng thái local và cách sửa job định kỳ]
- Bộ nhớ và đĩa local chỉ là cache ngắn hạn trong một request (ví dụ xử lý file upload trước khi đẩy lên S3).
- Request sau gần như chắc chắn tới process khác. `HttpSession` nằm trong bộ nhớ Tomcat; file upload lưu vào `/tmp/uploads` rồi request sau đọc lại; `@Scheduled` trong ứng dụng web cũng là trạng thái local.
- Sticky session: load balancer luôn gửi một người dùng về cùng một server; 12factor.net nói rõ đó là vi phạm.
- Job: tách thành process type riêng (Deployment worker 1 replica, hoặc Kubernetes CronJob), hoặc khoá phân tán (ShedLock dựa trên bảng DB). Idempotent (chạy lại không sai) là quan trọng nhất, vì kể cả có khoá, lease hết hạn vẫn có thể cho hai bản chạy chồng.
::::

## VII. Port binding: tự mở port

**Ý chính:** ứng dụng **tự chứa** web server (Tomcat/Jetty/Netty nhúng), không deploy WAR vào Tomcat dùng chung.

Port từ config `server.port=${PORT:8080}`; actuator riêng `management.server.port=8081` để health check, metric không ra Internet cùng API. Ứng dụng này thành backing service của ứng dụng khác qua URL.

## VIII. Concurrency: scale bằng process

**Ý chính:** chia theo **loại process** (`web` nhận HTTP, `worker` xử lý hàng đợi), mỗi loại scale độc lập.

Trên Kubernetes mỗi loại là một Deployment từ **cùng image**, scale bằng `replicas` hay HPA.

::::deep[Scale bằng thread hay bằng process: so sánh chi tiết]
12-factor không cấm thread: process là đơn vị **scale ra**, bên trong vẫn dùng virtual thread hoặc pool.

Mỗi Deployment khác nhau ở lệnh chạy. Ứng dụng không tự daemon hoá hay ghi file PID; nền tảng quản lý process.

:::tradeoff[Scale bằng thread trong một JVM hay bằng nhiều process]{level=mid}
- **Trong process**: thread pool, virtual thread của Java 21 tận dụng tốt một máy, dùng chung heap và cache, ít overhead. Nhưng bị giới hạn một máy, một JVM chết là mất hết, GC pause ảnh hưởng mọi request trong process.
- **Nhiều process** (12-factor): scale gần như tuyến tính qua nhiều máy, chịu lỗi tốt, mỗi loại việc scale riêng. Đổi lại: mỗi JVM tốn vài trăm MB, khởi động mất thời gian, cache local bị nhân bản.
- Thực tế: virtual thread hoặc pool hợp lý trong mỗi process, số process (pod) theo tải. Tách web và worker thành Deployment riêng để việc nặng ở nền không tranh CPU với request người dùng.
:::
::::

## IX. Disposability: khởi động nhanh, tắt êm

**Ý chính:** process bị bật, dừng bất cứ lúc nào (deploy, scale, node bị thu hồi).

| Yêu cầu | Cách làm |
| --- | --- |
| **Khởi động nhanh** (vài giây) | Lazy init, bớt auto-configuration, CDS/CRaC, native image |
| **Tắt êm khi SIGTERM** | Ngừng nhận mới, xong request đang chạy; worker NACK job |
| **Chịu chết đột ngột** (`SIGKILL`) | Job **reentrant**: transaction hoặc idempotent ([Idempotency](/posts/idempotency-trong-he-thong-phan-tan)) |

Spring Boot 3.4+ **bật mặc định** graceful shutdown (trước đó đặt `server.shutdown=graceful`).

::::deep[Ứng dụng thử chỉ dùng JDK: config từ môi trường, SIGTERM và kết quả chạy]
Ứng dụng đọc config từ môi trường và từ chối khởi động nếu thiếu, mở port theo `PORT`, log JSON ra stdout. Khi nhận SIGTERM nó báo "chưa sẵn sàng", chờ request đang chạy xong rồi mới dừng.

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

Thiếu config thì dừng ngay với một lỗi gom đủ mọi vấn đề:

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
::::

:::pitfall[ENTRYPOINT dạng shell làm JVM không nhận được SIGTERM]{level=mid}
PID 1 là `/bin/sh -c`, không chuyển SIGTERM; dùng dạng exec `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`.
:::

:::pitfall[Pod nhận SIGTERM trước khi được gỡ khỏi load balancer nên vẫn bị gửi request mới]{level=senior}
SIGTERM và gỡ khỏi Endpoints chạy **song song**; cần `preStop` sleep và grace period đủ dài.
:::

::::deep[Chi tiết tắt pod: SIGKILL, PID 1 và Endpoints]
- Graceful shutdown mặc định áp cho web server nhúng; thời gian chờ mỗi phase là `spring.lifecycle.timeout-per-shutdown-phase` (mặc định 30s).
- Lazy init có chọn lọc, Class Data Sharing (CDS); native image chỉ khi thật cần. Worker trả job đang làm về hàng đợi (NACK, không commit offset). Chết đột ngột gồm cả mất điện; reentrant là chạy lại từ đầu vẫn đúng ([Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan)).
- SIGTERM là tín hiệu "hãy dừng" mà nền tảng gửi trước. Phần container và Kubernetes phối hợp graceful shutdown, `preStop`, readiness trong rolling update: [Chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).
- Với `ENTRYPOINT java -jar app.jar` (dạng shell), hết `terminationGracePeriodSeconds` (mặc định 30 giây) Kubernetes gửi SIGKILL: request đang chạy bị cắt, shutdown hook không chạy, span và log cuối mất. Có thể dùng script kết thúc bằng `exec java ...`.
- Kiểm tra: `docker stop` phải dừng trong vài giây, không phải đúng 10 giây (thời gian chờ mặc định của Docker trước khi SIGKILL).
- [Hệ điều hành cho backend](/posts/he-dieu-hanh-kernel-process-thread): vì sao PID 1 đặc biệt, exit code 143 khác 137 thế nào, khi nào cần init thật như `tini` (`docker run --init`) để chuyển tín hiệu và dọn process zombie.
- kube-proxy, ingress và load balancer cần vài giây để cập nhật; ứng dụng đóng listener ngay thì request vẫn đang được định tuyến tới nhận lỗi kết nối.
- `preStop` hook ngủ vài giây (`sleep 5`, hoặc `lifecycle.preStop.sleep` từ Kubernetes 1.30) trước khi SIGTERM tới ứng dụng; readiness chuyển sang lỗi ngay khi bắt đầu tắt; `terminationGracePeriodSeconds` lớn hơn preStop cộng thời gian drain của Spring.
::::

## X. Dev/prod parity: dev giống production

**Ý chính:** thu hẹp ba khoảng cách **thời gian**, **con người**, **công cụ**.

| Khoảng cách | Thu hẹp |
| --- | --- |
| Thời gian | Deploy liên tục nhiều lần mỗi ngày |
| Con người | Người viết code tham gia deploy và theo dõi |
| Công cụ | Testcontainers cho mọi test chạm database và broker |

::::deep[H2 hay Testcontainers: so sánh chi tiết]
Ví dụ ba khoảng cách: code viết hôm nay, vài tuần sau mới lên; dev viết, ops deploy; dev dùng H2/SQLite, production dùng PostgreSQL.

Khoảng cách công cụ gây bug khó chịu nhất: test pass trên H2, production lỗi vì khác cú pháp, lock, kiểu dữ liệu. Testcontainers chạy PostgreSQL, Kafka, Redis thật trong Docker khi test; dùng cùng loại backing service ở mọi nơi.

:::tradeoff[Test với H2 trong bộ nhớ hay Testcontainers với đúng database production]{level=mid}
- **H2/HSQLDB**: khởi động trong mili giây, không cần Docker. Nhưng chế độ tương thích PostgreSQL chỉ gần đúng: không có `jsonb`, `SKIP LOCKED`, partial index, isolation khác; migration Flyway viết cho PostgreSQL phải có bản riêng. Test xanh không chứng minh gì về production.
- **Testcontainers** (PostgreSQL, Kafka, Redis thật trong Docker): đúng version, đúng hành vi; Spring Boot 3.1+ có `@ServiceConnection` nên gần như không phải cấu hình. Đổi lại: cần Docker trong CI, mỗi container khởi động mất vài giây (dùng chung cho cả suite, hoặc reusable container khi dev).
- Mình dùng Testcontainers cho mọi test chạm database và broker, và Docker Compose (Spring Boot 3.1+ tự chạy `compose.yaml` khi dev) để máy dev chạy đúng version như production.
:::
::::

## XI. Logs: dòng sự kiện ra stdout

**Ý chính:** không tự ghi hay xoay vòng file log; ghi sự kiện ra **stdout**, môi trường chạy thu đi.

Đừng đặt `logging.file.name`; dùng log JSON (Spring Boot 3.4: `logging.structured.format.console=ecs` hoặc `logstash`) kèm trace id.

:::pitfall[Ghi log ra file bên trong container]{level=junior}
`/var/log/app.log` nằm trên filesystem tạm: `kubectl logs` không thấy, xoá container là mất, đầy đĩa node làm pod bị evict.
:::

::::deep[Phía sau stdout]
- Logback của Spring Boot mặc định log ra console.
- Môi trường chạy (Docker, Kubernetes, agent như Fluent Bit, Vector, OTel Collector) thu, gắn metadata, chuyển tới kho log. Log có cấu trúc để lọc theo field thay vì regex.
- Agent thu log, kho lưu, field nào nên có: [logging tập trung với ELK và structured log](/posts/logging-tap-trung-elk-va-structured-log).
- Buộc phải ghi file (thư viện cũ) thì mount volume và chạy sidecar đọc nó; còn lại ghi ra stdout/stderr.
- Tinh thần "ứng dụng chỉ phát sự kiện, không quyết định chúng đi đâu" nay áp dụng cho cả metric và trace qua OpenTelemetry: [Distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry).
::::

## XII. Admin processes: việc quản trị chạy một lần

**Ý chính:** migration, script sửa dữ liệu, REPL chạy như **process một lần** từ cùng image và config.

Trên Kubernetes: một Job từ cùng image, khác lệnh. Không SSH vào pod production chạy SQL bằng tay.

::::deep[Migration lúc khởi động hay Job riêng: so sánh chi tiết]
Process quản trị dùng cùng release (cùng code) và config với process thường; console REPL cũng vậy. Job có thể thay bằng init container hoặc hook của Helm/Argo CD. SSH chạy SQL tay thì không review, không lịch sử, không lặp lại được.

Code quản trị nằm cùng repo, deploy cùng ứng dụng để không lệch version. Migration chạy lúc khởi động thì đơn giản; thành Job riêng trước rollout thì an toàn hơn. Đặt Flyway thành một bước riêng trong pipeline, trước rollout: [CI/CD cho backend](/posts/ci-cd-pipeline-cho-backend).

:::tradeoff[Chạy migration lúc ứng dụng khởi động hay thành một Job riêng]{level=senior}
- **Lúc khởi động** (mặc định của Spring Boot khi có Flyway/Liquibase): đơn giản, không quên được. Flyway giữ khoá trên database nên nhiều pod không chạy migration hai lần, nhưng các pod khác đứng chờ. Migration dài (thêm index trên bảng lớn) làm pod trượt startup probe và restart vòng lặp. Tài khoản DB của ứng dụng phải có quyền DDL.
- **Job riêng trước khi rollout** (Kubernetes Job, hook pre-upgrade của Helm, bước pipeline): chạy một lần với tài khoản có quyền DDL, ứng dụng chỉ cần DML. Lỗi migration thì dừng rollout trước khi có pod mới. Đổi lại: thêm một bước, phải đảm bảo thứ tự Job → Deployment.
- Dù chọn cách nào, migration phải tương thích ngược (expand → migrate → contract), vì lúc rolling update pod cũ và mới cùng chạy trên schema mới.
:::
::::

## Những gì 12-factor không nói, hoặc đã cần hiểu lại

**Ý chính:** tinh thần vẫn đúng, vài khái niệm cần hiểu rộng ra.

| Điểm | Nay hiểu thế nào |
| --- | --- |
| PaaS kiểu Heroku (2011) | Kubernetes gánh phần lớn V, VI, VIII, IX, XI |
| "Biến môi trường" | ConfigMap, Secret mount thành file, secret manager |
| "Logs" | Telemetry: log, metric, trace |
| Còn thiếu | Health check, bảo mật giữa service, API contract, chịu lỗi |

::::deep[Beyond the Twelve-Factor App và bản mã nguồn mở]
- Viết năm 2011 cho PaaS kiểu Heroku. Kubernetes gánh ở tầng nền tảng, nhưng ứng dụng vẫn phải viết đúng: config ngoài, không trạng thái, xử lý SIGTERM. "Biến môi trường" nên hiểu là "do môi trường cung cấp"; log thành log có cấu trúc. Còn thiếu cả chịu lỗi khi backing service chậm.
- "Beyond the Twelve-Factor App" (Kevin Hoffman, 2016) bổ sung API first, telemetry, authentication and authorization.
- Tháng 11/2024 Heroku mở mã nguồn 12-factor cho cộng đồng duy trì; chủ đề được bàn nhiều nhất là logging, telemetry và định danh ứng dụng.
::::

## Bài tập

### Bài 1: Chấm điểm một ứng dụng

Đề: một service Spring Boot có các đặc điểm sau. Chỉ ra yếu tố bị vi phạm và cách sửa.

- (a) `application-prod.yml` trong repo chứa mật khẩu DB.
- (b) CI build jar cho staging, sau khi test xong thì build lại jar cho production.
- (c) Session đăng nhập lưu trong `HttpSession`, load balancer bật sticky session.
- (d) Log ghi vào `/app/logs/app.log`.
- (e) Job đối soát `@Scheduled(cron = "0 0 2 * * *")` trong cùng ứng dụng, chạy 4 replica.
- (f) Migration chạy bằng cách dev SSH vào server và chạy `psql -f`.
- (g) Test dùng H2, production dùng PostgreSQL 16.
- (h) `Dockerfile` có `ENTRYPOINT java -jar app.jar`.

::::deep[Lời giải bài 1]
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
::::

### Bài 2: Cấu hình tắt êm trên Kubernetes

Đề: service xử lý request tối đa khoảng 10 giây. Mỗi lần deploy, client thấy vài chục lỗi 502 và "connection reset". Viết cấu hình Spring Boot và Kubernetes để deploy không lỗi.

::::deep[Lời giải bài 2]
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

Thứ tự khi tắt:

1. `preStop` cho ingress và kube-proxy vài giây gỡ pod khỏi danh sách trước khi ứng dụng đóng listener.
2. Spring nhận SIGTERM, readiness chuyển sang `REFUSING_TRAFFIC`, web server ngừng nhận kết nối mới và chờ tối đa 20 giây cho request đang chạy (gấp đôi request dài nhất).
3. `terminationGracePeriodSeconds` bao trọn cả hai, cộng phần dư cho đóng connection pool, flush log và span.

Kèm `ENTRYPOINT` dạng exec và `maxUnavailable: 0` trong chiến lược rolling update. Mình chưa chạy cấu hình Kubernetes này; phần graceful shutdown của JVM đã thử ở mục IX.
::::

## Ghi nhớ

- [ ] Phép thử "mở mã nguồn repo"; vì sao `application-prod.yml` chứa mật khẩu là vi phạm.
- [ ] Build image một lần, tag commit SHA; rollback là chạy lại release trước.
- [ ] Ba vi phạm "process có trạng thái", gồm `@Scheduled` trên nhiều replica, và cách sửa.
- [ ] Tắt pod không rơi request: `ENTRYPOINT` exec, `preStop`, readiness, graceful shutdown, grace period.
- [ ] Migration lúc khởi động hay thành Job; vì sao phải expand/contract.
- [ ] Log ra stdout dạng JSON; Testcontainers thay H2.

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
