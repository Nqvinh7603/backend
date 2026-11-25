---
title: "Java 17 và 21 cho backend: record, sealed, pattern matching và những gì đáng nâng cấp"
description: "Những thay đổi từ Java 8/11 lên 17/21 mà dev backend dùng hằng ngày: record làm DTO với Jackson (và vì sao không làm JPA entity), sealed interface, pattern matching cho switch và record pattern, text block, sequenced collections, HttpClient, kèm ví dụ mô hình kết quả thanh toán và ghi chú migrate lên Spring Boot 3."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [java-21, record, sealed-class, pattern-matching, java-migration]
---

Nhiều team vẫn viết Java 21 như Java 8: POJO 60 dòng, chuỗi `if instanceof` dài, `default` nuốt mọi trường hợp lạ. Bài này chọn ra những tính năng từ 8/11 lên 17/21 thật sự đổi cách viết code backend, mô hình một domain bằng sealed + record + switch exhaustive, và lập kế hoạch nâng cấp.

:::summary
- LTS là 8, 11, 17, 21, 25; Spring Boot 3 và 4 cần **Java 17+**, virtual thread cần 21.
- **Record**: class dữ liệu bất biến (nông), validation trong compact constructor; làm DTO, **không** làm JPA entity.
- **Sealed interface** liệt kê đủ kiểu con; compiler biết tập đó là đóng.
- **Switch pattern** (21) trên sealed type không cần `default`: thêm kiểu con là **lỗi biên dịch**.
- Bẫy số 1: viết `default` trong switch trên sealed type, tắt kiểm tra exhaustive.
- JSON đa hình vẫn cần `@JsonTypeInfo` + `@JsonSubTypes`; `List<Result>` ở top-level mất field `type`.
- Migrate 8 → 17 vỡ ở `javax` → `jakarta`, module Java EE bị bỏ, thư viện đụng nội bộ JDK.

**Hình dung:** sealed + record như tờ khai có danh sách ô cố định, và compiler kiểm tra không ai bỏ sót ô nào.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  J8["Java 8: lambda, stream"] --> J11["11: var lambda, HttpClient, String helpers"]
  J11 --> J17["17: record, sealed, text block, switch expression"]
  J17 --> J21["21: switch pattern, record pattern, sequenced, virtual thread"]
  J17 --> SB3["Spring Boot 3+: cần 17, jakarta.*"]
  J21 --> DOM["Domain: sealed + record + switch không default"]
  DOM --> CHK["Thêm kiểu con = lỗi biên dịch"]
```

::::sheet
### Từ Java 8 lên 21 có gì
Spring Boot 3 và 4 đều cần **Java 17+**, virtual thread cần **21**. Phần đáng giá nhất là mô hình dữ liệu và rẽ nhánh an toàn.

```mermaid
flowchart TD
  J8["8: lambda, stream"] --> J11["11: HttpClient, isBlank, strip"]
  J11 --> J16["16: record, instanceof pattern"]
  J16 --> J17["17: sealed class, interface"]
  J17 --> J21["21: switch pattern, record pattern"]
  J17 -- "cần 17+" --> SB["Spring Boot 3 và 4"]
  J21 -- "cần 21" --> VT["virtual thread"]
```

### Record: dữ liệu bất biến một dòng
Record sinh sẵn constructor, accessor, `equals`, `hashCode`, `toString`. Kiểm tra và chuẩn hoá đặt trong **compact constructor**, chạy trước khi gán field.

```java
record Money(BigDecimal amount, String currency) {
  Money { // compact constructor
    Objects.requireNonNull(amount, "amount");
    if (amount.signum() < 0)
      throw new IllegalArgumentException("< 0");
    amount = amount.setScale(2); // 1 -> 1.00
  }
}
```

```mermaid
flowchart TD
  N["Money.vnd(1)"] --> Q{"amount null hoặc âm?"}
  Q -- "có" --> X["ném exception"]
  Q -- "không" --> S["setScale(2): 1 thành 1.00"]
  S --> F["gán field amount = 1.00"]
  F --> E["equals new Money(1.00, VND): true"]
```

### Record dùng ở đâu
Bất biến chỉ là **nông**: component `List` cần `List.copyOf`. Hibernate cần constructor rỗng và class không `final`, nên record **không làm entity**.

```mermaid
flowchart TD
  Q1{"Là JPA @Entity?"} -- "có" --> C["class thường"]
  Q1 -- "không" --> Q2{"State đổi sau khi tạo?"}
  Q2 -- "có" --> C
  Q2 -- "không" --> R["record: DTO, Money, projection"]
  R -- "có component List" --> LC["List.copyOf"]
  R -- "lỗi người dùng nhập" --> BV["Bean Validation"]
```

### Sealed interface: tập kiểu con đóng
`sealed ... permits A, B` báo compiler **chỉ** các kiểu này được implement. Mỗi kiểu con phải `final` (record sẵn final), `sealed` hoặc `non-sealed`.

```mermaid
flowchart TD
  P["sealed interface PaymentResult"] -- "permits" --> A["Approved: txId, charged"]
  P --> D["Declined: reason, message"]
  P --> R["RequiresAction: redirectUrl"]
  P --> F["Failed: provider, retryable"]
  D -- "reason" --> E["enum DeclineReason"]
```

### Switch pattern không cần default
Switch trên sealed type được kiểm tra **đủ trường hợp**. Thêm `Refunded` vào `permits` là lỗi biên dịch ở mọi switch chưa xử lý.

```java
int status = switch (r) { // r: PaymentResult
  case Approved a -> 200;
  case Declined d
      when d.reason() == FRAUD_SUSPECTED -> 403;
  case Declined d -> 402; // case chung đặt sau
  case RequiresAction ra -> 202;
  case Failed f -> f.retryable() ? 503 : 502;
}; // không default
```

```mermaid
flowchart TD
  A["permits thêm Refunded"] --> Q{"switch có default?"}
  Q -- "không" --> C["lỗi biên dịch, sửa ngay"]
  Q -- "có" --> D["Refunded lặng lẽ vào default"]
```

### Nâng cấp 8 lên 21
Cú pháp cũ vẫn chạy; thứ vỡ là **thư viện và namespace**. Nâng từng bước có test: JDK trước, framework sau, tính năng mới cuối cùng.

```mermaid
flowchart TD
  A["Java 8"] -- "thêm JAXB, nâng Lombok, Mockito" --> B["chạy trên JDK 17"]
  B -- "sửa hết deprecation" --> C["Spring Boot 2.7"]
  C -- "javax → jakarta, Hibernate 6" --> D["Spring Boot 3"]
  D -- "dùng dần" --> E["Java 21: record, sealed, switch"]
```

### Ghi nhớ
- LTS: 8, 11, 17, 21, 25; Spring Boot 3+ cần 17.
- Record hợp DTO, không hợp JPA entity.
- Sealed + switch không `default`: quên case là lỗi biên dịch.
- Case cụ thể (`when`) đặt trước case chung.
### Điểm phỏng vấn
- Vì sao record không làm entity? → Hibernate cần constructor rỗng, field gán được, proxy.
- Sealed giải quyết gì? → Tập kiểu con đóng, compiler kiểm tra đủ case.
- Migrate 8 lên 17 vỡ ở đâu? → `javax` → `jakarta`, module Java EE bỏ, nội bộ JDK.
### Lỗi thường gặp
- Viết `default` trong switch trên sealed type, tắt kiểm tra exhaustive.
- Serialize `List<Result>` thẳng bằng `ObjectMapper`, mất field `type`.
- Dùng `--add-opens` lâu dài thay vì nâng thư viện cũ.
::::

## 1. Từ Java 8 đến 21: cái gì thật sự đáng biết

**Ý chính:** giá trị nằm ở mô hình dữ liệu, rẽ nhánh an toàn, tiện ích hằng ngày và virtual thread.

| Version | Tính năng |
| --- | --- |
| 10 | `var` |
| 11 (LTS) | `HttpClient`, `String.isBlank/strip/lines/repeat` |
| 14 | Switch expression, NPE có thông báo rõ |
| 15 | Text block `"""` |
| 16 | Record, pattern matching cho `instanceof`, `Stream.toList()` |
| 17 (LTS) | Sealed class/interface |
| 21 (LTS) | Switch pattern, record pattern, sequenced collections, virtual thread |

::::deep[Vì sao từng tính năng quan trọng ở backend]
- `var`: bớt lặp kiểu dài như `Map<String, List<Order>>`.
- `HttpClient`: client HTTP chuẩn, không cần thư viện ngoài cho việc đơn giản.
- Switch expression trả giá trị, không lọt case; log NPE chỉ đúng chỗ `null`.
- Text block: SQL, JSON trong test đọc được. Record: DTO một dòng; pattern `instanceof` bỏ ép kiểu thủ công.
- Sealed: tập kiểu con đóng, compiler kiểm tra đủ. Java 21: mô hình domain an toàn; I/O-bound dễ scale.
- Bốn nhóm: mô hình dữ liệu (record, sealed), rẽ nhánh an toàn (switch expression, pattern matching), tiện ích (text block, `var`, String, collection), concurrency (virtual thread).
- Java 25 (LTS, 9/2025) đã ra; bài này tập trung 17/21 vì đó là mức đa số service đang chạy và là baseline của Spring Boot 3.
::::

## 2. Record: dữ liệu bất biến một dòng

**Ý chính:** record sinh sẵn constructor, accessor, `equals`, `hashCode`, `toString`; kiểm tra và chuẩn hoá đặt trong **compact constructor**.

```java
record Money(BigDecimal amount, String currency) {
    Money {
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(currency, "currency");
        if (amount.signum() < 0) throw new IllegalArgumentException("amount must be >= 0");
        if (!currency.matches("[A-Z]{3}")) throw new IllegalArgumentException("currency must be ISO 4217: " + currency);
        amount = amount.setScale(2);              // gán lại tham số, field nhận giá trị đã chuẩn hoá
    }
    static Money vnd(long v) { return new Money(BigDecimal.valueOf(v), "VND"); }
}

Money.vnd(1).equals(new Money(new BigDecimal("1.00"), "VND"));   // true nhờ setScale
```

Record ngầm là `final`, field đều `final`, không `extends` được class khác. Bất biến chỉ **nông**: component `List` cần `List.copyOf`; component mảng thì `equals` so tham chiếu, gần như luôn là bug.

::::deep[Quy tắc của record]
- Compact constructor không lặp lại tham số, chạy trước khi gán field.
- Record implement được interface, không có field instance ngoài component.
- Chi tiết copy phòng thủ ở [bài bất biến](/posts/bat-bien-equals-hashcode-va-final); phần cơ bản về record và bất biến cũng ở [bài bất biến, equals/hashCode](/posts/bat-bien-equals-hashcode-va-final).
::::

### 2.1. Record làm DTO với Jackson, không làm JPA entity

**Ý chính:** Jackson 2.12+ dùng constructor chính tắc, nên record là mặc định cho DTO; JPA entity cần class mutable nên record không làm được.

```java
record CreateOrderRequest(@JsonProperty("customer_id") String customerId, List<String> skus, int quantity) {
    CreateOrderRequest {
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        skus = List.copyOf(skus);                 // copy phòng thủ, đồng thời chặn phần tử null
    }
}
// {"customer_id":"c-42","skus":["A","B"],"quantity":2} -> CreateOrderRequest[customerId=c-42, skus=[A, B], quantity=2]
// quantity = 0 -> ValueInstantiationException: ... problem: quantity must be > 0
```

| Dùng record cho | Không dùng record cho |
| --- | --- |
| Request/response DTO, message Kafka, `@ConfigurationProperties` | JPA `@Entity`: cần constructor rỗng, field gán được, class không `final` để tạo proxy lazy |
| Projection của Spring Data JPA (`select new ...` hoặc DTO projection) | Object có state thay đổi (giỏ hàng đang sửa) |
| Value object: `Money`, `OrderId`; `@Embeddable` (Hibernate 6.2+) | Class cần kế thừa |

:::pitfall[Lỗi validation trong compact constructor đến client như lỗi JSON chung chung]{level=mid}
Ném `IllegalArgumentException` trong compact constructor khiến Spring trả 400 "JSON parse error", client không biết field nào sai. Lỗi nhập liệu dùng Bean Validation (`@NotBlank`, `@Positive`); compact constructor giữ bất biến kỹ thuật.
:::

::::deep[Jackson bọc lỗi compact constructor thế nào]
Mình chạy với Jackson 2.19: lỗi từ compact constructor được bọc trong `ValueInstantiationException`; trong Spring nó thành `HttpMessageNotReadableException` (400). Bean Validation trên component cho thông báo theo từng field, xem [DTO và validation](/posts/dto-response-va-validation-rest-spring). Compact constructor giữ các bất biến mà object **không bao giờ** được vi phạm (không `null`, chuẩn hoá scale). Giá trị cấu hình cũng hợp làm record; object có vòng đời thì không.
::::

## 3. Sealed interface: tập kiểu con đóng

**Ý chính:** `sealed interface X permits A, B, C` nói với compiler "chỉ A, B, C được implement X", nên switch trên `X` được kiểm tra đủ mà không cần `default`.

| Quy tắc | Chi tiết |
| --- | --- |
| Kiểu con | `final` (record sẵn final), `sealed` (đóng tiếp) hoặc `non-sealed` (mở lại) |
| Vị trí | Cùng module, hoặc cùng package nếu không dùng module; cùng file thì bỏ được `permits` |
| Dùng cho | Kết quả nhiều dạng, sự kiện domain, lệnh; không cho plugin hay strategy của thư viện |

Enum khi mọi giá trị cùng hình dạng, sealed + record khi mỗi trường hợp mang dữ liệu riêng ([bài enum](/posts/enum-va-nested-class)).

::::deep[Sealed: ví dụ dùng và không dùng]
- Kết quả nhiều dạng: thành công, từ chối, lỗi.
- Không dùng cho điểm mở rộng mà bên ngoài cần thêm implement. `non-sealed` mở lại cho bất kỳ ai kế thừa.
- Switch trên enum ở [bài enum](/posts/enum-va-nested-class).
::::

## 4. Pattern matching: instanceof, switch và record pattern

**Ý chính:** pattern vừa kiểm tra kiểu vừa gán biến, record pattern tách luôn component; trong switch, compiler kiểm tra cả **đủ** lẫn **thứ tự**.

```java
if (o instanceof Approved a && a.charged().amount().signum() > 0) { ... }        // Java 16
if (o instanceof Approved(String tx, Money(var amt, var cur), var at)) { ... }   // record pattern lồng, Java 21
```

| Điểm mới | Hành vi |
| --- | --- |
| **Dominance** | `case A a` đặt trước `case A a when a.x() > 0` là lỗi biên dịch; case cụ thể đặt trước |
| **`null`** | Vẫn ném `NullPointerException`, trừ khi có `case null ->` |
| **Biên dịch riêng** | Thư viện thêm kiểu con mà không build lại: `MatchException` lúc chạy |
| **`_`** | Preview ở 21, chính thức từ 22; ở 21 dùng `var x` |

::::deep[Chi tiết pattern trong switch]
- Pattern đi kèm `when` để thêm điều kiện (Java 21). Thứ tự: case trước không được nuốt case sau.
- Thông báo lỗi dominance: "this case label is dominated by a preceding case label".
- `_` là unnamed pattern, bỏ qua component không dùng; ở 21 viết `var x` rồi không dùng.
- Switch expression cơ bản (mũi tên, `yield`) ở [bài toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java).
::::

## 5. Ví dụ chính: mô hình kết quả thanh toán

**Ý chính:** bốn loại kết quả, mỗi loại dữ liệu riêng: sealed + record, map sang HTTP bằng switch không `default`.

```java
sealed interface PaymentResult permits Approved, Declined, RequiresAction, Failed {}
record Approved(String txId, Money charged, Instant at) implements PaymentResult {}
record Declined(DeclineReason reason, String message) implements PaymentResult {}
record RequiresAction(String redirectUrl, Instant expiresAt) implements PaymentResult {}   // 3-D Secure
record Failed(String provider, Throwable cause, boolean retryable) implements PaymentResult {}
enum DeclineReason { INSUFFICIENT_FUNDS, CARD_EXPIRED, FRAUD_SUSPECTED }

static HttpReply toHttp(PaymentResult r) {
    return switch (r) {
        case Approved(var tx, var money, var at) -> new HttpReply(200, "paid " + money.amount() + " tx=" + tx);
        case Declined(var reason, var msg) when reason == DeclineReason.FRAUD_SUSPECTED -> new HttpReply(403, "blocked");
        case Declined(var reason, var msg) -> new HttpReply(402, reason + ": " + msg);
        case RequiresAction(var url, var exp) -> new HttpReply(202, "redirect " + url);
        case Failed f when f.retryable() -> new HttpReply(503, "retry later (" + f.provider() + ")");
        case Failed f -> new HttpReply(502, "provider error " + f.provider());
    };   // không default
}
```

Sáu kết quả mẫu cho ra 200, 402, 403, 202, 503, 502. Thêm `record Refunded(String txId)` vào `permits`:

```text
Payment.java:28: error: the switch expression does not cover all possible input values
        return switch (r) {
               ^
```

Compiler đưa ra danh sách mọi chỗ cần sửa: bug "quên trạng thái mới" chuyển từ production về lúc build.

:::tradeoff[`default` trong switch trên sealed type]{level=senior}
| | Kết quả |
| --- | --- |
| **Không `default`** | Mặc định cho sealed type service tự sở hữu; thêm kiểu con là lỗi biên dịch |
| **Có `default`** | Kiểu con mới lặng lẽ rơi vào nhánh chung, thường sai nghiệp vụ |
| Kiểu từ thư viện ngoài | Rủi ro `MatchException`; bắt ở tầng biên và log rõ |
:::

:::pitfall[JSON đa hình với sealed vẫn cần khai báo subtype, và `List` ở top-level mất field `type`]{level=senior}
Thiếu `@JsonSubTypes` thì đọc ném `InvalidTypeIdException ... known type ids = []`. `List` ở top-level mất `type` do type erasure: bọc trong `record Page(List<PaymentResult> items)` hoặc dùng `om.writerFor(new TypeReference<List<PaymentResult>>() {})`.
:::

::::deep[Cấu hình Jackson cho sealed PaymentResult và kết quả chạy thử]
```java
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
    @JsonSubTypes.Type(value = Approved.class, name = "APPROVED"),
    @JsonSubTypes.Type(value = Declined.class, name = "DECLINED")})
sealed interface Result permits Approved, Declined {}
record Approved(String txId, long amount) implements Result {}
record Declined(String reason) implements Result {}
```

```text
writeValueAsString(new Approved("tx-1", 1))        -> {"type":"APPROVED","txId":"tx-1","amount":1}
writeValueAsString(new Wrapper(List.of(declined))) -> {"results":[{"type":"DECLINED","reason":"X"}]}
writerFor(TypeReference<List<Result>>)            -> [{"type":"DECLINED","reason":"Y"}]
writeValueAsString(List.of(approved, declined))   -> [{"txId":"tx-1","amount":150000},{"reason":"CARD_EXPIRED"}]
readValue({"type":"REFUNDED"})                    -> InvalidTypeIdException: known type ids = [APPROVED, DECLINED]
```

So với Java 8: một class `PaymentResult` với `status` và năm field nullable, hoặc chuỗi `if instanceof`. Không `default` nghĩa là thêm kiểu con là lỗi ở mọi chỗ chưa xử lý; với kiểu ngoài, đừng trả một giá trị "hợp lý".

Jackson 2.19 chưa tự đọc `permits`, kể cả khi đã có `@JsonTypeInfo`. Có đủ annotation rồi, `om.writeValueAsString(List.of(approved, declined))` vẫn ra `[{"txId":...},{"reason":...}]` **không có** `type`, vì Jackson chỉ thấy `List<Object>`. Hay gặp khi tự serialize cho Kafka hay Redis.

Tên type (`"APPROVED"`) là hợp đồng API: đừng dùng `Id.CLASS` (lộ tên class, đổi package là vỡ client, từng là nguồn lỗ hổng deserialization). Spring Boot 4 dùng Jackson 3 (package `tools.jackson`), annotation vẫn ở `com.fasterxml.jackson.annotation`.
::::

## 6. Những thay đổi nhỏ dùng hằng ngày

**Ý chính:** không đổi kiến trúc, nhưng bỏ được nhiều code thừa và thư viện phụ (đã chạy trên JDK 21).

| Tính năng (version) | Dùng thế nào |
| --- | --- |
| **Text block** (15) | `"""` giữ xuống dòng, bỏ thụt lề chung; SQL, JSON trong test |
| **`var`** (10) | Biến cục bộ khi vế phải đã rõ kiểu |
| **NPE có thông báo** (14, mặc định từ 15) | Chỉ đúng mắt xích `null` |
| **Sequenced collections** (21) | `getFirst()`, `getLast()`, `reversed()` thay `list.get(list.size() - 1)` |
| **String** (11, 12, 15) | `isBlank`, `strip`, `lines`, `repeat`; `indent`, `transform`; `formatted` |
| **`HttpClient`** (11) | HTTP/1.1, HTTP/2, sync/async; luôn đặt `connectTimeout` và `timeout` |
| **Virtual thread** (21) | Spring Boot 3.2+: `spring.threads.virtual.enabled=true` |

::::deep[Chi tiết từng thay đổi nhỏ]
- Text block: `\` cuối dòng nối dòng.
- `var` chỉ cho biến cục bộ có khởi tạo, ví dụ `var byStatus = new HashMap<String, List<Long>>()`; tránh khi vế phải là method trả kiểu mơ hồ.
- NPE: `c.address().city().length()` báo `Cannot invoke "Address.city()" because the return value of "Customer.address()" is null`.
- Sequenced collections cho `List`, `LinkedHashSet`, `Deque`; `firstEntry()`, `pollLastEntry()`, `putFirst()` cho `LinkedHashMap`.
- `strip` bỏ cả khoảng trắng Unicode, `trim` thì không.
- `HttpClient`: `sendAsync` trả `CompletableFuture`, từ 21 là `AutoCloseable`; xem [timeout và retry](/posts/timeout-retry-va-circuit-breaker).
- Virtual thread: thread rẻ cho việc I/O-bound; bẫy pinning ở [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread).
::::

::::deep[Code chạy thử: sequenced collections, String, text block và HttpClient]
```java
List<String> list = new ArrayList<>(List.of("a", "b", "c"));
list.getFirst() + list.getLast() + " " + list.reversed();        // ac [c, b, a]

LinkedHashMap<String, Integer> lhm = new LinkedHashMap<>();
lhm.put("x", 1); lhm.put("y", 2); lhm.put("z", 3);
lhm.firstEntry(); lhm.reversed();                                  // x=1, {z=3, y=2, x=1}
lhm.putFirst("w", 0); lhm.pollLastEntry();                         // {w=0, x=1, y=2, z=3}, rồi lấy ra z=3
List.of(1, 2).reversed().add(3);                                   // UnsupportedOperationException: view vẫn không sửa được

"  \u2003hi\u2003 ".strip();                                // "hi"   (trim() còn " hi ": em space không bị bỏ)
"order %s total %,d".formatted("o1", 1500000);                     // order o1 total 1,500,000

String sql = """
    SELECT id, status
    FROM orders
    WHERE customer_id = ? \
    AND status = 'PAID'
    """;                                                           // dòng 3 nối với dòng 4

// gọi một com.sun.net.httpserver.HttpServer cục bộ dựng trong cùng chương trình
try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build()) {
    HttpRequest req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/health"))
        .timeout(Duration.ofSeconds(3)).header("Accept", "application/json").GET().build();
    HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
    // 200 {"status":"UP"} HTTP_1_1
}
```
Server cục bộ chỉ nói HTTP/1.1 nên `version()` là `HTTP_1_1`. Trong Spring Boot thường dùng `RestClient`/`WebClient`; `HttpClient` hợp cho thư viện nhỏ, CLI, test không muốn thêm dependency.
::::

## 7. Nâng cấp 8 → 17 → 21

**Ý chính:** cú pháp cũ vẫn chạy; thứ vỡ là thư viện và namespace. Nâng từng bước có test: JDK, framework, rồi tính năng mới.

| # | Hay vỡ | Xử lý |
| --- | --- | --- |
| 1 | Module Java EE bị bỏ ở 11: JAXB (`javax.xml.bind`), `javax.annotation`, JAX-WS | Thêm dependency rõ ràng |
| 2 | Đóng nội bộ JDK ở 16/17: `InaccessibleObjectException` | Nâng thư viện; `--add-opens` chỉ là tạm |
| 3 | Spring Boot 3: Java 17, `javax.*` → `jakarta.*`, Hibernate 6 | Lên 2.7 trước, sửa hết deprecation |
| 4 | Mặc định UTF-8 từ 18 | Chỉ rõ charset khi đọc ghi file |
| 5 | Từ 9 mặc định G1 (Java 8 là Parallel GC) | Đo lại, đừng giữ cờ JVM cũ |

:::til[Spring Boot 4 vẫn giữ baseline Java 17]{level=mid}
Spring Boot 4.0 (11/2025) cần Java 17+, Jakarta EE 11 và Jackson 3. Lên 17 là bắt buộc; lên 21 nếu muốn virtual thread và switch pattern.
:::

::::deep[Chi tiết từng điểm vỡ]
- Thư viện cũ dùng reflection vào `sun.*` hoặc field private của JDK; cần nâng Lombok, Mockito, ByteBuddy, Jackson, plugin Maven.
- `javax.persistence`, `javax.validation`, `javax.servlet` đổi sang `jakarta.*`; Hibernate 6 đổi một số HQL, kiểu ID sinh. Sau 2.7 mới lên 3.
- UTF-8: code không chỉ rõ charset sẽ đổi hành vi nếu máy chủ dùng charset khác.
- GC đổi thì latency và footprint đổi. Xem [bộ nhớ ảo và JVM](/posts/bo-nho-ao-page-cache-va-jvm).
- Spring Boot 4 khuyến nghị LTS mới nhất; lên 17 là điều kiện cho cả hai thế hệ Spring Boot hiện tại.
::::

## Bài tập

### 1. Từ chuỗi `if` sang sealed + record

**Đề:** code Java 8 tính giá dòng hàng có class `Discount` với `String type` (`"PERCENT"`, `"FIXED"`, `"BUY_X_GET_Y"`, `"NONE"`) và bốn field nullable, rồi chuỗi `if (type.equals(...))`. Viết lại bằng sealed interface + record có validation, và một switch không `default`. Kiểm tra với dòng hàng 100.000 × 5.

::::deep[Lời giải Bài 1: Discount sealed, BuyXGetY và enum làm trường hợp không dữ liệu]
```java
sealed interface Discount permits Percentage, FixedAmount, BuyXGetY, NoDiscount {}
record Percentage(int pct) implements Discount {
    Percentage { if (pct < 1 || pct > 90) throw new IllegalArgumentException("pct must be 1..90"); }
}
record FixedAmount(long amount) implements Discount {
    FixedAmount { if (amount <= 0) throw new IllegalArgumentException("amount must be > 0"); }
}
record BuyXGetY(int buy, int free) implements Discount {
    BuyXGetY { if (buy < 1 || free < 1) throw new IllegalArgumentException("buy and free must be >= 1"); }
}
enum NoDiscount implements Discount { INSTANCE }             // enum cũng làm kiểu con của sealed được

static long total(Line line, Discount d) {
    long gross = line.unitPrice() * line.qty();
    return switch (d) {
        case Percentage(int pct) -> gross * (100 - pct) / 100;
        case FixedAmount(long amount) -> Math.max(0, gross - amount);
        case BuyXGetY(int buy, int free) -> {
            int group = buy + free;
            int paidUnits = line.qty() / group * buy + Math.min(line.qty() % group, buy);
            yield paidUnits * line.unitPrice();
        }
        case NoDiscount n -> gross;
    };
}
```

```text
Percentage[pct=10] -> 450000
FixedAmount[amount=600000] -> 0
BuyXGetY[buy=2, free=1] -> 400000
INSTANCE -> 500000
```
Validation nằm ở nơi tạo object, nên không còn trạng thái "PERCENT mà pct null"; `Math.max(0, ...)` chặn giá âm; tiền dùng `BigDecimal` hoặc đơn vị nhỏ nhất kiểu `long` như ở đây.
::::

### 2. Kế hoạch nâng cấp một service

**Đề:** service đơn hàng chạy Java 11, Spring Boot 2.5, Hibernate 5, có JAXB để đọc file XML của đối tác. Lập kế hoạch lên Java 21 + Spring Boot 3, chia bước sao cho mỗi bước deploy được và quay lại được.

::::deep[Lời giải Bài 2: năm bước, mỗi bước một lần deploy]
1. **Build và chạy trên JDK 21, vẫn target 11**: nâng plugin Maven, Lombok, Mockito; theo dõi GC và latency so với trước.
2. **Spring Boot 2.5 → 2.7**: sửa mọi deprecation (`WebSecurityConfigurerAdapter` → bean `SecurityFilterChain`), dùng `spring-boot-properties-migrator` để thấy property đổi tên.
3. **Spring Boot 3.x**: `javax.*` → `jakarta.*` (OpenRewrite có recipe), JAXB lên `jakarta.xml.bind`, kiểm tra query Hibernate 6. Test tích hợp với DB thật ([Testcontainers](/posts/test-spring-boot-slice-va-testcontainers)) là lưới an toàn chính.
4. **Đặt `release` = 21** khi chắc không cần quay về JDK cũ.
5. **Dùng tính năng mới dần**: DTO mới bằng record, kết quả nhiều dạng bằng sealed; virtual thread bật sau khi đo và kiểm tra pinning.

Mỗi bước rollback được độc lập. Đừng gộp "đổi JDK + đổi framework + refactor sang record" trong một PR.
::::

## Ghi nhớ

- [ ] LTS 8, 11, 17, 21, 25; Spring Boot 3+ buộc lên 17.
- [ ] Record: compact constructor chuẩn hoá, `List.copyOf`; làm DTO, không làm JPA entity.
- [ ] Sealed + record + switch không `default`: thêm trường hợp là lỗi biên dịch.
- [ ] Case cụ thể (`when`) đặt trước case chung; `null` cần `case null ->`.
- [ ] Jackson: thiếu `@JsonSubTypes` thì lỗi; `List` ở top-level mất `type`.
- [ ] Nâng 8 → 17 vỡ ở module Java EE, nội bộ JDK, `javax` → `jakarta`.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| compact constructor | /kəmˈpækt kənˈstrʌktər/ | constructor rút gọn của record | "I normalise the scale in the compact constructor." |
| sealed hierarchy | /siːld ˈhaɪərɑːrki/ | cây kế thừa đóng | "A sealed hierarchy lets the compiler check every case." |
| exhaustive | /ɪɡˈzɔːstɪv/ | đủ mọi trường hợp | "The switch is exhaustive, so there's no default branch." |
| record pattern | /ˈrekərd ˈpætərn/ | pattern tách component | "A record pattern deconstructs the result right in the case label." |
| guard | /ɡɑːrd/ | điều kiện `when` | "I use a guard to split fraud declines from normal declines." |
| dominated case | /ˈdɑːmɪneɪtɪd keɪs/ | case bị case trước nuốt | "The compiler rejects a dominated case label." |
| LTS release | /ˌel tiː ˈes rɪˈliːs/ | bản hỗ trợ dài hạn | "We only run LTS releases in production." |
| strong encapsulation | /strɔːŋ ɪnˌkæpsjuˈleɪʃn/ | đóng nội bộ JDK | "Old libraries broke because of strong encapsulation in Java 17." |
| namespace migration | /ˈneɪmspeɪs maɪˈɡreɪʃn/ | đổi tên package | "The javax to jakarta namespace migration was the biggest change." |
| polymorphic JSON | /ˌpɑːliˈmɔːrfɪk ˈdʒeɪsən/ | JSON nhiều kiểu con | "Polymorphic JSON still needs explicit subtype names." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
