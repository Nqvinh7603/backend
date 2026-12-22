# MiniWallet: mã khởi đầu và test nghiệm thu / starter code and acceptance tests

[Tiếng Việt](#tiếng-việt) · [English](#english)

## Tiếng Việt

Mỗi chặng của dự án MiniWallet (trang **Bài tập** trên steelreed.com) có một thư mục ở đây:

```text
phase-N/
  starter/     dự án Maven chạy được, phần cần viết là TODO (bạn chép thư mục này đi)
  acceptance/  test nghiệm thu JUnit, starter và solution cùng dùng
  solution/    một bản tham khảo qua hết test (đọc sau khi đã tự làm)
```

### Bắt đầu

Cần **JDK 25**. Chặng 1, 2, 3, 6 cần **Docker** chạy sẵn: test dựng PostgreSQL, Redis, Kafka bằng Testcontainers. Maven không cần cài, `./mvnw` tự tải.

Tải zip của chặng ở trang **Bài tập** (`https://steelreed.com/downloads/miniwallet/miniwallet-phase-1.zip`), giải nén rồi chạy:

```bash
cd miniwallet-phase-1/starter
./mvnw verify
```

Muốn để code trong repo của mình: dùng cả thư mục vừa giải nén (giữ `starter/` và `acceptance/` nằm cạnh nhau, vì `pom.xml` đọc test từ `../acceptance`), rồi `git init` trong đó. Sửa code trong `starter/`, không sửa `acceptance/`.

### Thế nào là xong một chặng

`./mvnw verify` trong `starter/` báo **BUILD SUCCESS**: mọi test nghiệm thu qua. Lúc mới chép về, lệnh này đỏ; đó là việc của bạn. Mỗi chặng có `README.md` ghi test nào ứng với bài tập nào.

| Chặng | Xây gì | Docker | Xong khi |
| --- | --- | --- | --- |
| 0 | `Money`, `Account`, chuyển tiền trong bộ nhớ, phí theo hạng | không | Money đúng trong `HashSet`; lỗi nghiệp vụ không đổi số dư; 16 thread không lệch tổng, không deadlock |
| 1 | `wallet-service`: mở tài khoản, số dư, chuyển tiền, lịch sử | PostgreSQL | API đúng, lỗi là ProblemDetail có `code`; 40 lệnh đồng thời không lost update, không âm tiền; lịch sử keyset + index |
| 2 | Idempotency-Key, outbox, cache Redis, rate limit | PostgreSQL, Redis | 20 request cùng key chuyển một lần; mỗi transfer một event, hai relay không trùng; số dư không cũ; lệnh thứ 6 trong phút là `429` |
| 3 | `payment` (IPN) và `notification` qua Kafka | PostgreSQL, Kafka | IPN trùng, muộn, ví lỗi vẫn cộng tiền một lần; tắt notification thì thông báo tới trễ, không mất; event trùng một thông báo |
| 4 | JWT, link nhận tiền base62, SSE | không | chỉ chủ đọc số dư; token hết hạn, sai khoá, bị sửa là `401`; `/p/{code}` trả `302`; số dư đẩy qua SSE |
| 5 | Requirement thành test, probe, metric, shard | không | bốn requirement nạp tiền qua; liveness/readiness UP; metric trên `/actuator/prometheus`; consistent hashing chuyển ~1/3 key |
| 6 | `bnpl-service`: hạn mức, lịch trả góp, job thu | PostgreSQL | tổng các kỳ đúng từng đồng; ngày đến hạn theo giờ Việt Nam; hai lượt job cùng lúc trừ một lần |

CI (`.github/workflows/miniwallet.yml`) chạy cả 7 chặng: `solution` phải xanh, `starter` phải biên dịch được nhưng đỏ test. Chạy y như CI ở máy mình: `scripts/check-phase.sh <N> <solution|starter>`.

Phiên bản: Spring Boot 4.2, Java 25, JUnit Jupiter 6 (API giống JUnit 5), Testcontainers 2, Jackson 3. Các chặng độc lập nhau: chặng N không cần code của chặng N-1, nên làm từ chặng nào cũng được.

## English

Every stage of the MiniWallet project (the **Exercises** page on steelreed.com) has a folder here:

```text
phase-N/
  starter/     a runnable Maven project; the parts to write are TODOs (copy this one)
  acceptance/  JUnit acceptance tests, shared by starter and solution
  solution/    one reference implementation that passes them (read it after trying)
```

### Getting started

You need **JDK 25**. Stages 1, 2, 3 and 6 also need **Docker** running: the tests start PostgreSQL, Redis and Kafka with Testcontainers. No Maven install needed, `./mvnw` downloads it.

Download the stage's zip from the **Exercises** page (`https://steelreed.com/downloads/miniwallet/miniwallet-phase-1.zip`), unzip it, then run:

```bash
cd miniwallet-phase-1/starter
./mvnw verify
```

To keep the code in your own repo: use the whole unzipped folder (keep `starter/` next to `acceptance/`, because `pom.xml` reads the tests from `../acceptance`), then `git init` inside it. Change code in `starter/`, never in `acceptance/`.

### What "done" means

`./mvnw verify` inside `starter/` prints **BUILD SUCCESS**: every acceptance test passes. Right after copying it fails; that is your work. Each stage's `README.md` maps tests to exercises.

| Stage | What you build | Docker | Done when |
| --- | --- | --- | --- |
| 0 | `Money`, `Account`, in-memory transfers, fee by tier | no | Money works in a `HashSet`; business errors leave balances alone; 16 threads keep the total, no deadlock |
| 1 | `wallet-service`: open account, balance, transfer, history | PostgreSQL | the API is right, errors are ProblemDetails with a `code`; 40 concurrent transfers lose no update and never overdraw; keyset history with an index |
| 2 | Idempotency-Key, outbox, Redis cache, rate limit | PostgreSQL, Redis | 20 requests with one key move money once; one event per transfer, two relays never duplicate; no stale balance; the 6th transfer in a minute gets `429` |
| 3 | `payment` (IPN) and `notification` over Kafka | PostgreSQL, Kafka | duplicate or late IPNs and a failing wallet still credit once; with notification down, notices arrive late but are not lost; a redelivered event gives one notice |
| 4 | JWT, base62 pay links, SSE | no | only the owner reads the balance; expired, wrong-key or tampered tokens get `401`; `/p/{code}` returns `302`; the balance is pushed over SSE |
| 5 | Requirements as tests, probes, metrics, sharding | no | four topup requirements pass; liveness/readiness are UP; a metric on `/actuator/prometheus`; consistent hashing moves ~1/3 of keys |
| 6 | `bnpl-service`: credit limit, installments, collection job | PostgreSQL | installments add up to the dong; due dates follow Vietnam time; two concurrent job runs debit once |

CI (`.github/workflows/miniwallet.yml`) runs all 7 stages: `solution` must pass, `starter` must compile and fail its tests. Run exactly what CI runs: `scripts/check-phase.sh <N> <solution|starter>`.

Versions: Spring Boot 4.2, Java 25, JUnit Jupiter 6 (same API as JUnit 5), Testcontainers 2, Jackson 3. Stages are independent: stage N does not need your stage N-1 code, so you can start anywhere.
