---
title: "Review code distributed lock bằng Redis: 6 lỗi thường gặp"
description: "Đọc lại một cài đặt distributed lock bằng Redis từ code mẫu: giá trị khoá hằng số và DEL không so token, TTL nhân 1000 hai lần, lấy nhiều khoá song song, unlock bất đồng bộ, vòng retry, và lease hết hạn khi failover. Viết lại cho đúng, fencing token, và khi nào nên dùng lock của database."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [redis, distributed-lock, lua-script, fencing-token, redlock, code-review]
---

> Cụm bài **Cache**: [1. Cache-aside và invalidation](/posts/cache-aside-va-invalidation) · [2. Sự cố cache: avalanche, breakdown, penetration](/posts/su-co-cache-avalanche-breakdown-penetration) · **3. Review code distributed lock bằng Redis**

Distributed lock bằng Redis trông đơn giản (`SET key value NX` là xong), nhưng bug chỉ lộ ra khi có GC pause, failover, hay hai request tranh nhau đúng một mili giây. Bài này review code mẫu của một dự án đặt vé máy bay, chạy thử sáu lỗi trên Redis 7 rồi viết lại. Câu hỏi cuối bài là "có cần Redis lock không", nên đọc trước [Transaction, isolation level và locking](/posts/transaction-isolation-locking) (lock của database, `SELECT ... FOR UPDATE`, advisory lock).

:::summary
- Lấy: `SET key <token ngẫu nhiên> NX PX ttl`; nhả: script Lua so token rồi mới `DEL`.
- Giá trị hằng + `DEL` không so token: xoá khoá người khác, hai bên cùng vào vùng găng.
- Nhiều khoá: lấy tuần tự theo thứ tự đã sắp xếp, chỉ nhả khoá mình giữ.
- Thời lượng cấu hình mang đơn vị (`Duration`, `30s`): code mẫu biến 5 phút thành 9,5 năm.
- Redis lock là **lease**: GC pause hoặc failover làm hai người cùng giữ; cần **fencing token**.
- Dòng DB thì dùng câu lệnh có điều kiện, version, `FOR UPDATE` thay vì Redis lock.
- Bẫy số 1: tin rằng Redis lock một mình đảm bảo đúng đắn.

**Hình dung:** Redis lock như thẻ giữ chỗ có hạn giờ. Hết giờ thì người khác được lấy, dù bạn chưa xong; chỉ khi quầy (tài nguyên) kiểm tra số thẻ thì người cầm thẻ cũ mới bị chặn.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  A{"Lock cho việc gì?"} -->|"Dòng DB"| B["Điều kiện, version, FOR UPDATE"]
  A -->|"Việc ngoài DB"| C["SET token NX PX ttl"]
  C --> D["Nhiều khoá: theo thứ tự"]
  D --> E["Làm việc trong lease"]
  E --> F["Unlock: Lua so token"]
  E -.->|"GC pause, failover"| G["Hai người cùng giữ"]
  G --> H["Fencing token ở tài nguyên"]
```

::::sheet
### Lock để tiết kiệm hay để đúng
Câu hỏi đầu tiên khi review: lock này để **hiệu quả** (tránh làm một việc hai lần) hay để **đúng đắn** (hai bên cùng chạy là sai dữ liệu)?

| Loại | Ví dụ | Đủ chưa |
| --- | --- | --- |
| Hiệu quả | Hai pod cùng gửi email | Một node `SET NX PX` |
| Đúng đắn | Bán một ghế hai lần | Cần thêm fencing token |

### Lấy và nhả khoá đúng cách
Lấy bằng một lệnh nguyên tử có **token ngẫu nhiên** và TTL. Nhả và gia hạn đều phải **so token** trong script Lua, vì Redis chạy cả script không xen lệnh khác.

```lua
-- SET lock:order:42 <uuid> NX PX 30000
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
```

### Năm lỗi code trong bài mẫu
Code mẫu khoá bằng giá trị hằng `1` rồi `DEL` không so token, nên xoá nhầm khoá của người khác và hai bên cùng vào **vùng găng**.

- TTL nhân 1000 hai lần: 5 phút thành 9,5 năm
- Nhiều khoá lấy song song: giữ chéo, **livelock**
- Unlock bất đồng bộ trên thread pool không giới hạn
- Retry không jitter, `catch` trả `false` khi Redis chết

### Lease hết hạn và fencing token
Redis lock là **lease**: tự hết hạn. GC pause dài hơn TTL hoặc failover làm hai người cùng giữ; chỉ tài nguyên kiểm tra **fencing token** mới chặn được người cũ.

```mermaid
sequenceDiagram
  participant A
  participant B
  participant DB
  A->>A: lấy khoá, token 1, rồi GC pause
  B->>DB: hết TTL, B lấy khoá, ghi token 2
  A->>DB: tỉnh dậy, ghi token 1
  DB-->>A: từ chối vì 1 nhỏ hơn 2
```

### Khi nào dùng lock của database
Phần lớn "cần distributed lock" thực ra là hai request ghi **cùng một dòng DB**. Khoá DB nằm trong transaction, tự nhả khi commit hoặc kết nối chết.

```mermaid
flowchart TD
  A{"Việc cần khoá"} -->|"Dòng DB"| B["UPDATE có điều kiện, unique"]
  B --> C["version hoặc FOR UPDATE"]
  A -->|"API ngoài, file, job"| D["Redis lock + token"]
```

### Ghi nhớ
- Lấy: `SET key token NX PX ttl`; nhả: Lua so token.
- Nhiều khoá: lấy tuần tự theo thứ tự đã sắp xếp.
- Thời lượng cấu hình dùng `Duration` (`30s`), không dùng `long` thuần.
- Cần đúng đắn: fencing token ở tài nguyên.
### Điểm phỏng vấn
- Vì sao unlock phải dùng Lua? → So token và xoá trong một bước nguyên tử.
- Redlock có đủ đúng đắn không? → Không, client bị pause vẫn ghi sai.
- Khi nào không cần Redis lock? → Dữ liệu là dòng DB: dùng điều kiện, version.
### Lỗi thường gặp
- Tin rằng Redis lock một mình đảm bảo đúng đắn.
- Thất bại giữa chừng rồi unlock cả khoá mình không lấy được.
- Nuốt `InterruptedException` trong `catch (Exception)` của vòng retry.
::::

## 1. Hai lý do để cần một lock

**Ý chính:** câu hỏi đầu tiên khi review: lock này để **tiết kiệm** hay để **đúng đắn** (cách chia của Martin Kleppmann).

| Loại | Ví dụ | Lock hỏng thì | Cần gì |
| --- | --- | --- | --- |
| Hiệu quả | Hai pod cùng gửi email báo cáo | Tốn thêm tài nguyên | Một Redis node `SET NX PX` |
| Đúng đắn | Bán một ghế cho hai người | **Sai dữ liệu** | Fencing token, hoặc lock của DB (mục 6) |

## 2. Primitive đúng

**Ý chính:** lấy khoá bằng một lệnh nguyên tử có token ngẫu nhiên và TTL; mở khoá và gia hạn đều so token trong script Lua.

```
SET lock:order:42 <token ngẫu nhiên> NX PX 30000
```

`NX`: chỉ một client lấy được; `PX 30000`: tự hết hạn sau 30 giây nếu client chết; **token ngẫu nhiên** (UUID): khi mở, chứng minh khoá **đang là của mình**.

Redis chạy cả script Lua không xen lệnh khác, nên so token và xoá thành một bước:

```lua
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0
```

Gia hạn (việc chạy lâu hơn TTL) cũng so token: `if GET == token then PEXPIRE`.

## 3. Code được review

**Ý chính:** `RedisService` khoá bằng giá trị hằng `1`, mở bằng `delete(key)`; `DistributedLockService` lấy nhiều khoá song song và unlock bất đồng bộ.

::::deep[Trích đoạn code mẫu và cách dựng lại]
| Chỗ | Code mẫu làm gì |
| --- | --- |
| `lock(key, ttl)` / `unlock(key)` | `setIfAbsent(key, 1, ttl)` / `delete(key)` |
| `lockWithRetry` | Backoff lũy thừa (50 ms × 2^n) đến khi tổng chờ vượt timeout |
| `DistributedLockService` | Đọc TTL/timeout từ cấu hình, nhân 1000 trong `@PostConstruct` |
| `lockWithRetry(List<String>)` | Lấy **các khoá song song** trên thread pool, thất bại thì unlock tất cả; `unlock` chạy bất đồng bộ |

Vài dòng đáng chú ý (trích tối thiểu):

```java
return redisTemplate.opsForValue().setIfAbsent(key, DefaultValue.NUMBER_ONE, ttlMillisecond, TimeUnit.MILLISECONDS);
...
public void unlock(String key) { redisTemplate.delete(generateKey(key)); }
...
lockTTL = lockTTLInSecond * 1000;                       // @PostConstruct
return redisService.lock(lockKey, lockTTL * 1000);      // lock()
...
if (!lockResult) { unlock(lockResultList.keySet()); }   // lockWithRetry(List)
CompletableFuture.runAsync(() -> redisService.unlock(lockKey), executor);
```

Mình dựng lại từng hành vi bằng Jedis trên Redis 7 để chạy các kịch bản ở mục 4.
::::

## 4. Sáu lỗi

**Ý chính:** năm lỗi đầu là lỗi code, sửa được; lỗi thứ sáu nằm ở bản chất lease, code client không chữa được.

| # | Lỗi | Hậu quả | Sửa |
| --- | --- | --- | --- |
| 1 | Giá trị hằng + `DEL` không so token | Xoá khoá của người khác | Token ngẫu nhiên + Lua |
| 2 | TTL nhân 1000 hai lần | 5 phút thành 9,5 năm | `Duration` trong cấu hình |
| 3 | Nhiều khoá song song, không thứ tự | Giữ chéo, livelock | Thứ tự đã sắp xếp hoặc Lua |
| 4 | Unlock bất đồng bộ | Khoá còn sau khi method trả về | Unlock đồng bộ trong `finally` |
| 5 | Vòng retry | Ngủ vô ích, nuốt lỗi Redis | Deadline + jitter, ném exception |
| 6 | Lease hết hạn, failover | Hai người cùng giữ | Fencing token |

### Lỗi 1: giá trị khoá hằng số và `DEL` không so token

Mọi client set cùng giá trị `1`, và `unlock` xoá mà không hỏi khoá của ai:

1. A lấy khoá TTL 200 ms, rồi bị pause 300 ms (GC, query chậm).
2. Khoá hết hạn, B lấy khoá.
3. A tỉnh dậy, chạy `finally { unlock }`, xoá **khoá của B**.
4. C lấy khoá: B và C cùng ở trong vùng găng.

```
A lock(200ms): true
B lock: true
C lock while B still works: true  <- B and C both inside
```

:::pitfall[Mở khoá bằng `DEL` không kiểm tra chủ sở hữu xoá luôn khoá của người khác]{level=senior}
Unlock là `DEL key` thì client có khoá đã hết hạn xoá khoá client khác vừa lấy. Mỗi lần lấy dùng token ngẫu nhiên; unlock so token rồi xoá trong Lua (`if GET == token then DEL`).
:::

::::deep[Token + Lua chặn được, và unlock cả khoá không lấy được]
Vùng găng là đoạn code chỉ được một bên chạy tại một thời điểm. Cùng kịch bản với token + Lua:

```
A unlock with stale token: false
C lock while B works: false
B extend: 1, pttl=30000
B unlock: true
```

Trong `lockWithRetry(List)` còn tệ hơn: lấy thiếu một khoá thì code unlock **toàn bộ** key trong map kết quả, kể cả key mình **không** lấy được, tức là xoá khoá người khác đang giữ:

```
B results: {lock:seat:1=true, lock:seat:2=false}
seat 2 still locked by A? false  <- A's lock deleted by B
```

Lấy nhiều khoá mà thất bại giữa chừng thì chỉ mở những khoá mình thật sự giữ.
::::

### Lỗi 2: TTL bị nhân 1000 hai lần, và cấu hình không khớp

`lockTTLInSecond` được nhân 1000 trong `init()`, rồi `lock()` nhân 1000 **lần nữa**; cấu hình `ttl: 300000` (nhiều khả năng ý là 300.000 ms = 5 phút) thành:

```
intended 300000 ms = 5.0 min; actual 300000000000 ms = 9.5 years
```

:::pitfall[Thời lượng cấu hình dạng `long` không đơn vị dẫn đến TTL sai hàng nghìn lần]{level=mid}
`ttl: 300000` không nói giây hay mili giây, mỗi lớp đoán một kiểu. Dùng `java.time.Duration` trong `@ConfigurationProperties` (`ttl: 30s`, `max-wait: 2s`), thêm `@Validated` để cấu hình vô lý làm app không khởi động.
:::

::::deep[Đường 83 giờ, placeholder `timeout` và giới hạn cấu hình]
- Đường `lockWithRetry` chỉ nhân một lần, nên cùng cấu hình mà TTL là 83 giờ. Pod chết khi đang giữ khoá thì tài nguyên bị khoá 83 giờ (hoặc 9,5 năm).
- Tên biến `lockTTLInSecond` nói là giây, nhưng giá trị 300000 nhiều khả năng là mili giây.
- Code còn đọc `${app.transaction.lock.timeout}` nhưng file cấu hình chỉ có `ttl` và `wait`. Placeholder không có giá trị mặc định thì Spring không khởi động (`Could not resolve placeholder`). Một nhánh khác của repo vá bằng giá trị mặc định: lỗi bị che chứ không được sửa.
- Với `Duration`, Spring Boot tự chuyển đổi, đơn vị nằm ngay trong giá trị, không ai nhân tay. Giới hạn hợp lý cho `@Validated`: TTL từ 1 giây đến vài phút, để app không chạy sai.
::::

### Lỗi 3: lấy nhiều khoá song song, không theo thứ tự

X cần {1, 2}, Y cần {2, 1}: X giữ 1, Y giữ 2, cùng retry theo một lịch backoff, cùng thất bại, cùng nhả, lặp lại. Đó là **livelock**. Sửa: sắp xếp key rồi lấy **tuần tự**, hoặc một script Lua tất-cả-hoặc-không.

```
A locks {seat:2}: 1
B locks {seat:1, seat:2}: 0
seat:1 left behind by B? false
B unlock-all removes only its own: 0
```

::::deep[Hai cách sửa và trade-off]
Code mẫu lấy khoá nhiều ghế bằng các `CompletableFuture` song song nên không có thứ tự, và backoff không có jitter. Livelock giống deadlock, nhưng cả hai vẫn chạy và không ai tiến lên. Cộng lỗi 1, mỗi lần nhả còn xoá khoá của bên kia.

- **Thứ tự toàn cục**: sắp xếp key rồi lấy tuần tự; thất bại thì nhả khoá đã lấy theo thứ tự ngược. Hai request có tập giao nhau luôn tranh khoá nhỏ nhất trước, nên không giữ chéo được.
- **Tất cả hoặc không** bằng một script Lua: kiểm tra mọi key chưa tồn tại rồi set tất cả. Trên Redis Cluster, key trong một script phải cùng slot, nên dùng hash tag: `{flight:9}:seat:1`, `{flight:9}:seat:2`.

:::tradeoff[Lấy nhiều khoá: tuần tự có thứ tự hay một script Lua tất-cả-hoặc-không]{level=senior}
- **Tuần tự theo thứ tự đã sắp xếp**: chạy trên mọi topology, key khác slot được; nhưng mất N round-trip và giữ khoá đầu lâu hơn trong lúc chờ khoá sau.
- **Lua tất-cả-hoặc-không**: một round-trip, không bao giờ giữ một phần; nhưng trên Cluster mọi key phải cùng slot (hash tag dồn vào một node, có thể thành hot key), và script càng dài càng chặn Redis lâu.
- **Song song không thứ tự** (như code mẫu): nhanh khi không tranh chấp, nhưng giữ chéo và livelock khi có tranh chấp. Không chọn.
:::
::::

### Lỗi 4: unlock bất đồng bộ trên thread pool không giới hạn

`unlock` đẩy `DEL` lên `Executors.newCachedThreadPool()` rồi trả về ngay, khi khoá **vẫn còn** và lỗi unlock không ai thấy. Unlock là một round-trip dưới 1 ms: gọi **đồng bộ** trong `finally` (hoặc `close()` của try-with-resources), log khi script trả 0.

::::deep[Hệ quả của unlock bất đồng bộ]
- Method trả về khi khoá vẫn còn; request tiếp theo của chính user đó có thể bị từ chối.
- Unlock lỗi thì không ai biết: exception nằm trong một future không ai đọc.
- Pod tắt có thể mất tác vụ unlock đang chờ, khoá nằm đến hết TTL (theo lỗi 2 là 9,5 năm).
- `newCachedThreadPool` không giới hạn số thread; Redis chậm thì mỗi lần lấy/nhả thêm một thread, service chết vì hết thread.
- Script trả 0 nghĩa là khoá đã hết hạn trước khi nhả, tức vùng găng có thể đã chồng lấn.
::::

### Lỗi 5: vòng retry

```java
do {
    if (setNx(key, keyTTL)) return true;
    wait = INIT_INTERVAL * (long) Math.pow(MULTIPLIER, retries);
    Thread.sleep(wait);
    retries++;
    totalWait += wait;
} while (totalWait <= retryTimeout);
```

Lần ngủ cuối không được thử lại, không jitter, không giới hạn mỗi lần chờ, và `catch` nuốt mọi lỗi.

:::pitfall[`catch (Exception) { return false; }` biến "Redis chết" thành "khoá đang bận"]{level=mid}
Caller không phân biệt được "bận" (409, thử lại sau) với "Redis chết" (503, circuit breaker, lock của DB), và `InterruptedException` bị nuốt. Trả `Optional.empty()` cho "bận", để exception hạ tầng đi lên.
:::

::::deep[Chi tiết từng lỗi của vòng retry]
- **Ngủ rồi không thử lại**: lần ngủ làm `totalWait` vượt timeout là lần ngủ cuối, vòng lặp thoát mà không gọi `setNx` nữa. Với timeout 10 giây, lần ngủ cuối 6,4 giây là vô ích.
- **Không jitter** (độ lệch ngẫu nhiên): client cùng bắt đầu sẽ retry cùng lúc, tranh nhau theo đợt.
- **Không giới hạn mỗi lần chờ**: 50 ms × 2^n tăng đến hàng chục giây.
- `totalWait` bỏ qua thời gian round-trip; nên dùng deadline theo `System.nanoTime()`.
- `catch (Exception e) { return false; }`: bắt chung `Exception` nuốt `InterruptedException`, mất cờ interrupt nên thread không dừng khi app shutdown. Khai báo `throws InterruptedException` (hoặc gọi lại `Thread.currentThread().interrupt()`).
::::

### Lỗi 6: lease hết hạn, failover, và vì sao cần fencing token

Sửa hết năm lỗi trên, Redis lock vẫn là **lease**. Nó hỏng khi **client bị pause lâu hơn TTL** (GC, VM treo, query chậm), hoặc khi **failover**: replication bất đồng bộ, replica lên primary **không có** khoá. Chữa thật bằng **fencing token**: mỗi lần lấy khoá nhận một số tăng dần (`INCR`), và **tài nguyên từ chối** số nhỏ hơn số lớn nhất đã thấy.

```sql
UPDATE seat SET holder = :holder, fence = :token
WHERE id = :id AND fence < :token;      -- 0 dòng nghĩa là token đã cũ: dừng lại
```

```
B writes with token 2: true
A (woke up) writes with token 1: false
stored value: B
```

Số đo ở [Optimistic hay pessimistic locking](/posts/optimistic-va-pessimistic-locking): Redis lock TTL 5 ms bọc 10 ms xử lý bán ra 311 vé cho chuyến bay 100 ghế; thêm kiểm tra cột `version` khi ghi (đóng vai fencing token) thì bán đúng 100.

::::deep[Redlock, Redisson và lịch sử lệnh SET NX PX]
- Pause: GC stop-the-world, VM bị treo, query DB chậm; client không biết mình đã mất khoá, vẫn ghi tiếp. Failover: A lấy khoá trên primary, primary chết trước khi lệnh chép sang replica, replica lên primary không có khoá, B lấy được. Client gửi fencing token kèm mỗi lần ghi.
- Redlock (lấy khoá trên đa số N node Redis độc lập) chữa được failover nếu các giả định về đồng hồ và độ trễ đúng. Kleppmann chỉ ra nó không cứu được client bị pause: không lock dựa trên thời gian nào ngăn được.
- Trong PR thật, các lỗi trên phải thành comment mà tác giả đọc là biết sửa gì. Mục "Review mẫu 2" của bài [Code review: hai buổi review mẫu](/posts/code-review-bat-dong-va-review-mau) viết lại chính các lỗi này thành comment có nhãn (TODO, QUESTION, FYI), mỗi comment kèm hậu quả cụ thể ("khoá 30 giây thành 8 tiếng") và cách sửa.

:::tradeoff[Redis lock một node, Redlock, Redisson watchdog hay fencing token]{level=senior}
- **Một node `SET NX PX` + token**: đủ cho lock **hiệu quả**; mất khoá khi failover hoặc khi pause lâu hơn TTL.
- **Redlock**: chịu được một số node chết, nhưng tốn N node độc lập, phụ thuộc giả định về đồng hồ, và không chống được client bị pause.
- **Redisson** (`RLock`): token theo thread, watchdog tự gia hạn mỗi `lockWatchdogTimeout/3` (mặc định 30 giây) khi không đặt lease time, reentrant, chờ bằng pub/sub thay vì polling. Watchdog giảm rủi ro hết hạn khi việc chạy lâu, nhưng JVM pause thì watchdog cũng pause.
- **Fencing token** ở tài nguyên: thứ duy nhất làm lock **đúng đắn** khi lease hết hạn; đòi hỏi tài nguyên kiểm tra được token (DB thì dễ, API bên thứ ba thường không).
:::

:::til[`SET NX PX` đã thay `SETNX` + `EXPIRE`]{level=junior}
Code cũ hay viết `SETNX key 1` rồi `EXPIRE key 30`: hai lệnh không nguyên tử, client chết giữa hai lệnh để lại khoá không bao giờ hết hạn. Từ Redis 2.6.12, `SET key value NX PX ms` làm cả hai trong một lệnh; `setIfAbsent(key, value, Duration)` của Spring Data Redis gửi đúng lệnh này. Redis 6.2 thêm `SET ... GET`, Redis 7 thêm `EXPIRETIME`, tiện khi debug khoá.
:::
::::

## 5. Viết lại

**Ý chính:** API trả `Lease` là `AutoCloseable`, dùng với try-with-resources nên không thể quên nhả.

```java
try (var lease = lock.tryAcquire("order:" + orderId, Duration.ofSeconds(30), Duration.ofSeconds(2))
        .orElseThrow(() -> new OrderBusyException(orderId))) {      // map thành 409
    // vùng găng: ngắn, không gọi ra ngoài mà không có timeout
}
```

Bên trong: token ngẫu nhiên, unlock/gia hạn bằng Lua so token, retry theo deadline có jitter; "bận" là `Optional.empty()`, Redis lỗi thì ném exception. Dùng Redisson thì không cần tự viết lớp này, nhưng vẫn phải tự lo fencing token.

::::deep[Lớp RedisLock đầy đủ]
```java
@Component
public class RedisLock {
    private static final Logger log = LoggerFactory.getLogger(RedisLock.class);
    private static final RedisScript<Long> UNLOCK = new DefaultRedisScript<>("""
        if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
        return 0
        """, Long.class);
    private static final RedisScript<Long> EXTEND = new DefaultRedisScript<>("""
        if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
        return 0
        """, Long.class);

    private final StringRedisTemplate redis;

    public RedisLock(StringRedisTemplate redis) { this.redis = redis; }

    /** Rỗng nghĩa là "bận"; exception nghĩa là "Redis không dùng được". */
    public Optional<Lease> tryAcquire(String name, Duration ttl, Duration maxWait) throws InterruptedException {
        String key = "lock:" + name;
        String token = UUID.randomUUID().toString();
        long deadline = System.nanoTime() + maxWait.toNanos();
        long backoffMs = 20;
        while (true) {
            if (Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key, token, ttl))) {
                return Optional.of(new Lease(key, token));
            }
            long remainingMs = (deadline - System.nanoTime()) / 1_000_000;
            if (remainingMs <= 0) return Optional.empty();
            long jittered = ThreadLocalRandom.current().nextLong(backoffMs / 2, backoffMs + 1);
            Thread.sleep(Math.min(jittered, remainingMs));      // InterruptedException đi lên
            backoffMs = Math.min(backoffMs * 2, 500);
        }
    }

    /** Nhiều tài nguyên: thứ tự toàn cục, tất cả hoặc không, chỉ nhả thứ mình giữ. */
    public Optional<List<Lease>> tryAcquireAll(List<String> names, Duration ttl, Duration maxWait) throws InterruptedException {
        List<Lease> held = new ArrayList<>();
        for (String name : names.stream().distinct().sorted().toList()) {
            Optional<Lease> lease = tryAcquire(name, ttl, maxWait);
            if (lease.isEmpty()) {
                held.reversed().forEach(Lease::close);
                return Optional.empty();
            }
            held.add(lease.get());
        }
        return Optional.of(held);
    }

    public final class Lease implements AutoCloseable {
        private final String key;
        private final String token;

        private Lease(String key, String token) { this.key = key; this.token = token; }

        public boolean extend(Duration ttl) {
            return Long.valueOf(1).equals(redis.execute(EXTEND, List.of(key), token, String.valueOf(ttl.toMillis())));
        }

        @Override
        public void close() {
            Long deleted = redis.execute(UNLOCK, List.of(key), token);
            if (deleted == null || deleted == 0) {
                log.warn("lock {} had expired before release: another holder may have run concurrently", key);
            }
        }
    }
}
```

`List.reversed()` là của Java 21 (Sequenced Collections).
::::

## 6. Khi nào không cần Redis lock

**Ý chính:** phần lớn "cần distributed lock" thực ra là hai request không được ghi đè nhau trên **cùng một dòng DB**; khi đó database khoá tốt hơn Redis.

Khoá của DB nằm trong transaction, tự nhả khi commit/rollback hoặc khi kết nối chết, và không có chuyện lease hết hạn giữa chừng.

| Cơ chế | Dùng khi |
| --- | --- |
| Câu lệnh có điều kiện, unique constraint | Thử trước: không cần lock, đúng tuyệt đối |
| Optimistic lock (cột `version`) | Tranh chấp hiếm |
| `SELECT ... FOR UPDATE` | Phải đọc rồi quyết định trong một transaction |
| Advisory lock | Khoá theo tên mà không cần dòng |
| Redis lock + fencing token | Việc ngoài transaction DB, hoặc DB là điểm nghẽn |

::::deep[Chi tiết từng cơ chế khoá của database]
:::tradeoff[Redis lock hay cơ chế của database]{level=senior}
- **Câu lệnh có điều kiện** (`UPDATE seat SET holder=? WHERE id=? AND holder IS NULL`) hoặc **unique constraint**: không cần lock, nhanh nhất, đúng tuyệt đối. Thử cách này trước.
- **Optimistic lock** (cột `version`): tranh chấp hiếm, không giữ gì giữa các request.
- **`SELECT ... FOR UPDATE`** (kèm `ORDER BY` để tránh deadlock, `SKIP LOCKED` cho hàng đợi): phải đọc rồi quyết định trong một transaction.
- **Advisory lock** (`pg_advisory_xact_lock(hash)` trên PostgreSQL, `GET_LOCK()` trên MySQL): khoá theo tên mà không cần dòng, tự nhả khi transaction kết thúc (bản `_xact` của Postgres).
- **Redis lock**: việc cần khoá **không** nằm trong transaction DB (gọi API ngoài, xử lý file, job trên nhiều pod), hoặc DB là điểm nghẽn. Cần đúng đắn thì kèm fencing token.
- Chi tiết: [Transaction, isolation level và locking](/posts/transaction-isolation-locking).
:::
::::

## Bài tập

### Bài 1: local cache danh sách sân bay

Đề: cài một local cache cho danh sách sân bay (mã, tên) theo kiểu read-aside, có TTL. Được dùng thư viện; không bắt buộc có DB, có thể hardcode danh sách.

::::deep[Lời giải Bài 1: Caffeine, Spring `@Cacheable` và review một lời giải hay gặp]
**Lời giải 1: Caffeine thuần, để thấy rõ hành vi.**

```java
record Airport(String code, String name) {}

Cache<String, List<Airport>> cache = Caffeine.newBuilder()
    .expireAfterWrite(Duration.ofSeconds(1))
    .maximumSize(1_000)
    .recordStats()
    .build();

List<Airport> airports() {
    return cache.get("all", k -> loadFromDb());   // read-aside + single-flight theo key
}
```

Chạy thử (loader giả lập query 200 ms, TTL 1 giây):

```
miss -> load from DB
hit (3 airports)
hit (3 airports)
after TTL: expired, next read goes to DB
naive check-then-put, 100 threads: DB calls = 100
cache.get(key, loader), 100 threads: DB calls = 1
cached list after a caller mutated it: [HAN, SGN, XXX]
```

Dòng cuối là cái bẫy: cache giữ **tham chiếu**, caller nào "lọc tạm" danh sách nhận được là sửa luôn bản trong cache cho mọi request khác. Lưu `List.copyOf(...)` (bất biến).

**Lời giải 2: Spring Boot 3 với `@Cacheable`.**

```java
@Configuration
@EnableCaching
class LocalCacheConfig {
    @Bean
    CacheManager localCacheManager(@Value("${app.cache.airports.ttl:10m}") Duration ttl) {
        CaffeineCacheManager manager = new CaffeineCacheManager("airports");
        manager.setCaffeine(Caffeine.newBuilder()
            .expireAfterWrite(ttl)
            .maximumSize(10_000)
            .recordStats());                     // lộ ra qua Actuator: cache.gets{result=hit|miss}
        manager.setAllowNullValues(false);
        return manager;
    }
}

@Service
class AirportService {
    private final AirportRepository repository;

    AirportService(AirportRepository repository) { this.repository = repository; }

    @Cacheable(cacheNames = "airports", key = "'all'", sync = true)
    public List<Airport> findAll() {
        log.info("airports: cache miss, loading from DB");
        return List.copyOf(repository.findAll());
    }
}
```

Với `logging.level.org.springframework.cache=TRACE`, lần đầu log "No cache entry for key 'all'" kèm câu SQL, lần sau "Cache entry for key 'all' found".

**Review một lời giải hay gặp.** Lời giải này đặt `@Cacheable(key = "#root.methodName", cacheNames = "localCache", cacheManager = "localCacheManager")` trên `findAll()` của repository, Caffeine `expireAfterWrite(20s)`, và `CaffeineCacheManager` đánh dấu `@Primary`. Đúng cho bài tập, nhưng đưa lên production thì:

- **Key va chạm**: một cache chung `localCache` với key là **tên method**. Repository khác có `findAll()` dùng cache này sẽ nhận danh sách sân bay khi hỏi danh sách hãng bay, rồi `ClassCastException`. Mỗi loại dữ liệu một cache name, key nói rõ nội dung.
- **Không `sync = true`**: hết hạn mỗi 20 giây là một đợt stampede nhỏ (100 request đồng thời = 100 query, như số đo ở trên).
- **Không `maximumSize`**: cache không giới hạn; key theo tham số thì bộ nhớ tăng mãi.
- **Mỗi pod một bản**: N pod hết hạn lệch nhau, có lúc pod A thấy sân bay mới còn pod B chưa. Dữ liệu đổi hiếm thì chấp nhận được; nếu không, dùng Redis hoặc broadcast invalidation (Redis pub/sub, client-side caching).
- **Trả list có thể sửa** từ cache (cái bẫy ở dòng cuối kết quả chạy).
- **`@Primary` cho local cache manager**: mọi `@Cacheable` không chỉ định `cacheManager` âm thầm thành local cache, kể cả thứ lẽ ra nằm ở Redis.

:::pitfall[Dùng chung một cache name với key là tên method làm các method trùng tên trả dữ liệu của nhau]{level=mid}
`@Cacheable(cacheNames = "localCache", key = "#root.methodName")` trên `findAll()` của hai repository sinh cùng key `findAll` trong cùng cache: method gọi sau nhận kết quả của method gọi trước, rồi `ClassCastException` ở chỗ khác. Mỗi loại dữ liệu một cache name riêng, key mô tả nội dung (`'all'`, `#id`). `SimpleKeyGenerator` mặc định chỉ dùng tham số, nên cũng không phân biệt được hai method.
:::
::::

### Bài 2: chọn cơ chế khoá cho đặt ghế

Đề: API giữ ghế cho chuyến bay, mỗi request giữ 1–4 ghế, ghế lưu ở bảng `seat(flight_id, seat_no, holder, held_until)` trên PostgreSQL. Có cần Redis lock không?

::::deep[Lời giải Bài 2: để PostgreSQL tự khoá]
Không. Giữ ghế là ghi vào chính các dòng trong DB, nên để DB tự khoá:

```sql
BEGIN;
SELECT seat_no FROM seat
WHERE flight_id = :f AND seat_no = ANY(:seats)
  AND (holder IS NULL OR held_until < now())
ORDER BY seat_no            -- thứ tự cố định: không deadlock giữa hai request giao nhau
FOR UPDATE;
-- đủ số ghế thì UPDATE ... SET holder = :user, held_until = now() + interval '10 minutes'; ngược lại ROLLBACK
COMMIT;
```

Với một ghế, một câu `UPDATE ... WHERE holder IS NULL` rồi kiểm tra số dòng bị ảnh hưởng là đủ. Redis lock chỉ cần nếu bước giữ ghế còn gọi hệ thống ngoài không có transaction chung; khi đó kèm fencing token lưu trong bảng `seat`.
::::

### Bài 3: hai request đặt cùng một ghế

Đề: hai request đến cùng lúc, cùng muốn đặt ghế A34_S012C trên chuyến FA634. Dùng distributed lock bằng Redis để tại một thời điểm chỉ một request được xử lý. Không cần cài database hay logic đặt chỗ.

::::deep[Lời giải Bài 3: Jedis, token và kiểm tra lại sau khi có khoá]
Lời giải dùng Jedis 5.2 (không cần Spring), chạy với Redis 7.4 và JDK 21. "Database" là một `ConcurrentHashMap` ghế → người giữ, đủ để thấy ai thắng:

```java
enum Result { BOOKED, SEAT_BUSY, SEAT_TAKEN }

static final String UNLOCK = """
    if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
    return 0
    """;
static final Map<String, String> seatOwner = new ConcurrentHashMap<>();   // "DB" giả lập

static Result book(JedisPooled redis, String flight, String seat, String user) throws InterruptedException {
    String key = "lock:seat:" + flight + ":" + seat;                     // khoá đúng tài nguyên
    String token = UUID.randomUUID().toString();                          // mỗi lần lấy một token
    String ok = redis.set(key, token, SetParams.setParams().nx().px(10_000));
    if (!"OK".equals(ok)) return Result.SEAT_BUSY;                        // người khác đang giữ: trả 409
    try {
        if (seatOwner.containsKey(seat)) return Result.SEAT_TAKEN;         // kiểm tra lại SAU khi có khoá
        Thread.sleep(100);                                                 // giả lập ghi DB, gọi API
        seatOwner.put(seat, user);
        return Result.BOOKED;
    } finally {
        redis.eval(UNLOCK, List.of(key), List.of(token));                  // chỉ xoá nếu vẫn là khoá của mình
    }
}
```

Hai thread chờ một `CountDownLatch` rồi cùng gọi `book(redis, "FA634", "A34_S012C", ...)`. Kết quả:

```text
alice -> SEAT_BUSY
bob -> BOOKED
owner = bob
lock left = false
rounds with booked != 1: 0
```

Dòng cuối là vòng kiểm tra mạnh hơn: 200 vòng, mỗi vòng 8 thread tranh một ghế mới, vòng nào cũng đúng một request `BOOKED`. Khoá được nhả sạch sau mỗi lần (`lock left = false`).

Ba điểm làm lời giải đúng:

- Token ngẫu nhiên và mở khoá bằng script so token (mục lỗi 1).
- Kiểm tra trạng thái ghế **sau** khi có khoá: request thua có thể lấy khoá ngay sau khi người thắng nhả, lúc đó phải trả `SEAT_TAKEN` chứ không đặt đè.
- Trả "bận" (409, client thử lại) thay vì chờ vô hạn.

Trong hệ thống thật, như bài 2 đã nói, câu lệnh có điều kiện trong database vẫn là hàng rào cuối cùng; khoá Redis chỉ giảm tranh chấp trước khi chạm DB.
::::

Các cấu trúc dữ liệu và chế độ triển khai Redis khác có ở [cụm bài Redis](/posts/redis-ben-trong-vi-sao-nhanh).

## Ghi nhớ

- [ ] Unlock so token trong Lua; `DEL` không so token xoá khoá người khác sau GC pause.
- [ ] Nhiều khoá: thứ tự đã sắp xếp hoặc Lua tất-cả-hoặc-không với hash tag.
- [ ] Unlock đồng bộ; retry theo deadline có jitter, không nuốt lỗi Redis.
- [ ] Thời lượng cấu hình dùng `Duration`, không dùng `long` không đơn vị.
- [ ] Redis lock là lease; Redlock không cứu client bị pause, fencing token thì có.
- [ ] Dữ liệu là dòng DB thì dùng lock của database.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| distributed lock | /dɪˈstrɪbjuːtɪd lɒk/ | khoá dùng chung giữa nhiều process | "We only use a distributed lock for work that isn't inside a database transaction." |
| lease | /liːs/ | khoá có thời hạn, tự hết | "A Redis lock is really a lease: it expires whether you're done or not." |
| critical section | /ˈkrɪtɪkl ˈsekʃn/ | vùng găng | "Keep the critical section short and give every call inside it a timeout." |
| fencing token | /ˈfensɪŋ ˈtəʊkən/ | số tăng dần để tài nguyên từ chối người giữ cũ | "The database rejects writes carrying an older fencing token." |
| failover | /ˈfeɪləʊvə/ | chuyển sang node dự phòng | "With asynchronous replication, a failover can lose a lock that was just acquired." |
| livelock | /ˈlaɪvlɒk/ | các bên vẫn chạy nhưng không ai tiến lên | "Acquiring keys in parallel without ordering led to a livelock under contention." |
| backoff | /ˈbækɒf/ | chờ tăng dần trước khi thử lại | "Retries use capped exponential backoff with jitter." |
| hash tag | /hæʃ tæɡ/ | phần `{...}` trong key quyết định slot trên Cluster | "We use a hash tag so all seat keys of a flight land in the same slot." |
| advisory lock | /ədˈvaɪzəri lɒk/ | khoá theo tên do DB quản lý | "A Postgres advisory lock is released automatically at the end of the transaction." |
| watchdog | /ˈwɒtʃdɒɡ/ | tiến trình tự gia hạn khoá | "Redisson's watchdog extends the lease while the holder is alive." |
