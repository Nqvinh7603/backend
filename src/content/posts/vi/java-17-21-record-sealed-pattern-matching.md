---
title: "Java 17, 21 và 25 cho backend: record, sealed, pattern matching và những gì đáng nâng cấp"
description: "Vì sao code Java 8 chạy trên JDK mới vẫn sinh bug 'quên trạng thái mới'; record làm DTO với Jackson (và vì sao không làm JPA entity), sealed interface, switch pattern không default, những gì Java 25 LTS thêm, kế hoạch nâng cấp lên Spring Boot 4 và cách duyệt code AI viết bằng Java hiện đại."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [java-21, record, sealed-class, pattern-matching, java-migration]
---

:::summary
```mermaid
flowchart LR
  J8["8: lambda, stream"] --> J17["17: record, sealed"]
  J17 --> J21["21: switch pattern, virtual thread"]
  J21 --> J25["25: constructor linh hoạt, scoped value"]
  J25 --> DOM["sealed + record + switch không default"]
```

- LTS là 8, 11, 17, 21, 25 (9/2025); Spring Boot 4 cần **Java 17+**, virtual thread cần 21.
- **Record** làm DTO và value object; bất biến nông, **không** làm JPA entity.
- **Sealed** + switch pattern không `default`: thêm kiểu con là **lỗi biên dịch**, không phải bug production.
- Java 25 thêm constructor linh hoạt, file nguồn rút gọn, scoped value; từ JDK 24 `synchronized` hết ghim virtual thread.
- JSON đa hình vẫn cần `@JsonTypeInfo`; Jackson 3 (Spring Boot 4) tự đọc `permits`, `List` ở top-level vẫn mất `type`.

**Đọc tiếp nếu:** team bạn còn viết POJO 60 dòng và chuỗi `if instanceof`, đang lên kế hoạch nâng Java hoặc Spring Boot, hoặc sắp duyệt một PR "hiện đại hoá" do AI viết.
:::

::::sheet
### Từ Java 8 lên 25 có gì
Spring Boot 3 và 4 đều cần **Java 17+**, virtual thread cần **21**, Java 25 là LTS mới nhất. Phần đáng giá nhất là mô hình dữ liệu và rẽ nhánh an toàn.

```mermaid
flowchart TD
  J8["8: lambda, stream"] --> J11["11: HttpClient, isBlank, strip"]
  J11 --> J16["16: record, instanceof pattern"]
  J16 --> J17["17: sealed class, interface"]
  J17 --> J21["21: switch pattern, record pattern"]
  J21 --> J25["25: constructor linh hoạt, scoped value"]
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

### Nâng cấp 8 lên 25
Cú pháp cũ vẫn chạy; thứ vỡ là **thư viện và namespace**. Nâng từng bước có test: JDK trước, framework sau, tính năng mới cuối cùng.

```mermaid
flowchart TD
  A["Java 8"] -- "thêm JAXB, nâng Lombok, Mockito" --> B["chạy trên JDK 17"]
  B -- "sửa hết deprecation" --> C["Spring Boot 2.7"]
  C -- "javax → jakarta, Hibernate 6" --> D["Spring Boot 3.5"]
  D -- "Jackson 3, Jakarta EE 11" --> D4["Spring Boot 4"]
  D4 -- "dùng dần" --> E["Java 25: record, sealed, switch"]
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

## 1. Vấn đề thật

Service thanh toán lưu kết quả bằng một class có `String status` và năm field nullable. Team thêm trạng thái `REFUNDED`; chuỗi `if` có nhánh `else` trả "paid". Ba tuần sau, 37 giao dịch đã hoàn tiền vẫn hiện "đã thanh toán". Mọi test xanh, compiler không báo gì.

## 2. Vì sao compiler không cứu được

**Ý chính:** khi tập trường hợp chỉ nằm trong đầu người viết (chuỗi, cờ, field nullable), compiler không biết còn thiếu nhánh nào. Khai báo tập đó trong kiểu thì thiếu nhánh thành lỗi biên dịch.

```mermaid
flowchart TD
  A["permits thêm Refunded"] --> Q{"switch có default?"}
  Q -- "không" --> C["lỗi biên dịch, sửa ngay"]
  Q -- "có" --> D["Refunded lặng lẽ vào default"]
```

| Cách mô hình | Thêm trạng thái mới thì |
| --- | --- |
| `String status` + field nullable | không ai báo; nhánh `else` nuốt trạng thái mới |
| `enum` + `switch` có `default` | biên dịch được, trạng thái mới vào `default` |
| Kiểu đóng (sealed) + switch không `default` | mọi chỗ chưa xử lý là lỗi biên dịch |

Ý này không riêng Java. Kotlin có `sealed class` và `when`, TypeScript có discriminated union kèm kiểm tra `never`, Rust có `enum` và `match` bắt buộc đủ nhánh. Go không có sum type nên phải dựa vào linter `exhaustive`.

## 3. Mô hình tư duy

**Ý chính:** chọn công cụ theo hình dạng dữ liệu: dữ liệu bất biến dùng record, tập trường hợp đóng dùng sealed, object có vòng đời dùng class thường.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Record | DTO, message Kafka, `@ConfigurationProperties`, value object (`Money`), projection | JPA `@Entity`, object có state đổi, cần kế thừa class |
| Enum | mọi trường hợp cùng hình dạng, không mang dữ liệu riêng | mỗi trường hợp có field khác nhau |
| Sealed + record | kết quả nhiều dạng, sự kiện domain, lệnh | điểm mở rộng cho plugin, bên ngoài cần thêm implement |
| Switch không `default` | sealed type service tự sở hữu | kiểu từ thư viện ngoài có thể thêm kiểu con |
| Virtual thread (21+) | việc I/O-bound, nhiều request chờ DB hay HTTP | việc CPU-bound |

Nâng cấp theo thứ tự: JDK → framework → tính năng mới, mỗi bước một lần deploy quay lại được.

## 4. Trong Java

**Ý chính:** bốn kiểu kết quả, mỗi kiểu dữ liệu riêng: sealed + record, map sang HTTP bằng switch không `default`.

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

Sáu kết quả mẫu cho ra 200, 402, 403, 202, 503, 502. Thêm `record Refunded(String txId)` vào `permits` thì build báo `the switch expression does not cover all possible input values` ở mọi switch chưa xử lý. Case cụ thể (`when`) phải đặt trước case chung; `null` vẫn ném `NullPointerException` trừ khi có `case null ->`.

Ngôn ngữ khác: Kotlin `sealed interface` + `when`; C# record + switch expression (chỉ cảnh báo khi thiếu nhánh); TypeScript union + `switch` với kiểm tra `never`.

::::deep[Từ Java 8 đến 25: bảng tính năng theo phiên bản]
| Version | Tính năng |
| --- | --- |
| 10 | `var` |
| 11 (LTS) | `HttpClient`, `String.isBlank/strip/lines/repeat` |
| 14 | Switch expression, NPE có thông báo rõ |
| 15 | Text block `"""` |
| 16 | Record, pattern matching cho `instanceof`, `Stream.toList()` |
| 17 (LTS) | Sealed class/interface |
| 21 (LTS) | Switch pattern, record pattern, sequenced collections, virtual thread |
| 22 | Unnamed variable và pattern `_` (JEP 456), Foreign Function & Memory API (JEP 454) |
| 23 | Markdown trong Javadoc (JEP 467) |
| 24 | `synchronized` không còn ghim virtual thread (JEP 491), Stream Gatherers (JEP 485), tắt hẳn Security Manager (JEP 486), AOT class loading (JEP 483) |
| 25 (LTS, 9/2025) | Constructor linh hoạt (JEP 513), file nguồn rút gọn và `main` không static (JEP 512), `import module` (JEP 511), scoped value (JEP 506), compact object header (JEP 519) |

- `var`: bớt lặp kiểu dài như `Map<String, List<Order>>`.
- `HttpClient`: client HTTP chuẩn, không cần thư viện ngoài cho việc đơn giản.
- Switch expression trả giá trị, không lọt case; log NPE chỉ đúng chỗ `null`.
- Text block: SQL, JSON trong test đọc được. Record: DTO một dòng; pattern `instanceof` bỏ ép kiểu thủ công.
- Sealed: tập kiểu con đóng, compiler kiểm tra đủ. Java 21: mô hình domain an toàn; I/O-bound dễ scale.
- Bốn nhóm: mô hình dữ liệu (record, sealed), rẽ nhánh an toàn (switch expression, pattern matching), tiện ích (text block, `var`, String, collection), concurrency (virtual thread).
- Sau 25 đã có JDK 26 (3/2026) và JDK 27 (9/2026), đều không phải LTS; LTS kế tiếp dự kiến là 29.
::::

::::deep[Java 25: những gì đáng dùng và những gì vẫn là preview]
```java
// JEP 513: kiểm tra tham số trước super(...); chưa được dùng this ở phần trước
class PositiveAmount extends Amount {
    PositiveAmount(long value) {
        if (value <= 0) throw new IllegalArgumentException("value must be > 0");
        super(value);
    }
}

// JEP 506: ScopedValue thay ThreadLocal cho dữ liệu theo request, hợp với virtual thread
static final ScopedValue<String> REQUEST_ID = ScopedValue.newInstance();
ScopedValue.where(REQUEST_ID, "req-42").run(() -> handle());   // trong handle(): REQUEST_ID.get()

// JEP 512 + 511: script nhỏ, không class, không public static
import module java.net.http;
void main() { IO.println("hello"); }
```

- **Constructor linh hoạt**: validate hoặc tính tham số trước khi gọi `super(...)`, thay cho method static phụ.
- **Scoped value**: giá trị bất biến, sống đúng phạm vi `run`, không cần `remove()` như `ThreadLocal`, rẻ khi có hàng triệu virtual thread.
- **Compact object header**: bật bằng `-XX:+UseCompactObjectHeaders`, giảm header từ 96 xuống 64 bit; JDK 27 bật mặc định. Chi tiết ở [bài garbage collector](/posts/garbage-collector-g1-zgc-va-oom).
- **JEP 491 (JDK 24)**: virtual thread chặn trong `synchronized` nhả platform thread, nên lời khuyên "đổi mọi `synchronized` sang `ReentrantLock`" không còn cần trên 24+; xem [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread).
- **Vẫn là preview** ở 25 (cần `--enable-preview`, không nên dùng production): primitive type trong pattern (JEP 507), structured concurrency (JEP 505), stable value (JEP 502). Ở JDK 27 chúng vẫn preview.
::::

::::deep[Record: quy tắc, DTO với Jackson và vì sao không làm entity]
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

record CreateOrderRequest(@JsonProperty("customer_id") String customerId, List<String> skus, int quantity) {
    CreateOrderRequest {
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        skus = List.copyOf(skus);                 // copy phòng thủ, đồng thời chặn phần tử null
    }
}
// {"customer_id":"c-42","skus":["A","B"],"quantity":2} -> CreateOrderRequest[customerId=c-42, skus=[A, B], quantity=2]
// quantity = 0 -> ValueInstantiationException: ... problem: quantity must be > 0
```

- Record ngầm là `final`, field đều `final`, không `extends` được class khác. Bất biến chỉ **nông**: component `List` cần `List.copyOf`; component mảng thì `equals` so tham chiếu, gần như luôn là bug.
- Compact constructor không lặp lại tham số, chạy trước khi gán field. Record implement được interface, không có field instance ngoài component.
- Jackson 2.12+ dùng constructor chính tắc, nên record là mặc định cho DTO.
- JPA `@Entity` cần constructor rỗng, field gán được, class không `final` để tạo proxy lazy. Record hợp value object (`Money`, `OrderId`), projection của Spring Data JPA (`select new ...` hoặc DTO projection) và `@Embeddable` (Hibernate 6.2+).
- Chi tiết copy phòng thủ và phần cơ bản về record ở [bài bất biến, equals/hashCode](/posts/bat-bien-equals-hashcode-va-final).

:::pitfall[Lỗi validation trong compact constructor đến client như lỗi JSON chung chung]{level=mid}
Ném `IllegalArgumentException` trong compact constructor khiến Spring trả 400 "JSON parse error", client không biết field nào sai. Lỗi nhập liệu dùng Bean Validation (`@NotBlank`, `@Positive`); compact constructor giữ bất biến kỹ thuật.
:::

Mình chạy với Jackson 2.19: lỗi từ compact constructor được bọc trong `ValueInstantiationException`; trong Spring nó thành `HttpMessageNotReadableException` (400). Bean Validation trên component cho thông báo theo từng field, xem [DTO và validation](/posts/dto-response-va-validation-rest-spring). Compact constructor giữ các bất biến mà object **không bao giờ** được vi phạm (không `null`, chuẩn hoá scale). Giá trị cấu hình cũng hợp làm record; object có vòng đời thì không.
::::

::::deep[Sealed và pattern matching: quy tắc chi tiết]
`sealed interface X permits A, B, C` nói với compiler "chỉ A, B, C được implement X".

| Quy tắc | Chi tiết |
| --- | --- |
| Kiểu con | `final` (record sẵn final), `sealed` (đóng tiếp) hoặc `non-sealed` (mở lại cho bất kỳ ai kế thừa) |
| Vị trí | Cùng module, hoặc cùng package nếu không dùng module; cùng file thì bỏ được `permits` |
| Dùng cho | Kết quả nhiều dạng (thành công, từ chối, lỗi), sự kiện domain, lệnh; không cho plugin hay strategy của thư viện |

Enum khi mọi giá trị cùng hình dạng, sealed + record khi mỗi trường hợp mang dữ liệu riêng ([bài enum](/posts/enum-va-nested-class)).

```java
if (o instanceof Approved a && a.charged().amount().signum() > 0) { ... }        // Java 16
if (o instanceof Approved(String tx, Money(var amt, var cur), var at)) { ... }   // record pattern lồng, Java 21
```

| Điểm mới | Hành vi |
| --- | --- |
| **Dominance** | `case A a` đặt trước `case A a when a.x() > 0` là lỗi biên dịch: "this case label is dominated by a preceding case label" |
| **`null`** | Vẫn ném `NullPointerException`, trừ khi có `case null ->` |
| **Biên dịch riêng** | Thư viện thêm kiểu con mà không build lại: `MatchException` lúc chạy |
| **`_`** | Preview ở 21, chính thức từ 22 (JEP 456); ở 21 dùng `var x` rồi không dùng |

- Pattern đi kèm `when` để thêm điều kiện (Java 21). Thứ tự: case trước không được nuốt case sau.
- Switch expression cơ bản (mũi tên, `yield`) ở [bài toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java).

Lỗi biên dịch khi thêm `Refunded`:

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
::::

::::deep[JSON đa hình với sealed: Jackson 2 và Jackson 3]
:::pitfall[JSON đa hình với sealed vẫn cần `@JsonTypeInfo`, và `List` ở top-level mất field `type`]{level=senior}
Jackson 2 cần thêm `@JsonSubTypes`; thiếu thì đọc ném `InvalidTypeIdException ... known type ids = []`. Jackson 3 tự đọc `permits` nhưng vẫn cần `@JsonTypeInfo`. Ở cả hai, `List` ở top-level mất `type` do type erasure: bọc trong `record Page(List<PaymentResult> items)` hoặc dùng `om.writerFor(new TypeReference<List<PaymentResult>>() {})`.
:::

```java
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({                                   // Jackson 2: bắt buộc; Jackson 3: bỏ được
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

Jackson 3 (Spring Boot 4 dùng, package `tools.jackson`; annotation vẫn ở `com.fasterxml.jackson.annotation`) tự lấy kiểu con từ `permits` (jackson-databind PR #5025, có từ 3.0). Chạy lại với Jackson 3.1.8, bỏ `@JsonSubTypes`. Không có `@JsonTypeName` thì type id mặc định là tên class kèm class bao (`"Sealed$Approved"`), đổi tên hay chuyển class là vỡ client. Thêm `@JsonTypeName("APPROVED")` trên từng record thì ra lại đúng `{"type":"APPROVED",...}` và `known type ids = [APPROVED, DECLINED]`. `List` ở top-level vẫn ra `[{"txId":"tx-1","amount":1},{"reason":"Y"}]`, không có `type`.

Tên type (`"APPROVED"`) là hợp đồng API: đừng dùng `Id.CLASS` (lộ tên class, đổi package là vỡ client, từng là nguồn lỗ hổng deserialization).
::::

::::deep[Những thay đổi nhỏ dùng hằng ngày và code chạy thử]
| Tính năng (version) | Dùng thế nào |
| --- | --- |
| **Text block** (15) | `"""` giữ xuống dòng, bỏ thụt lề chung; SQL, JSON trong test; `\` cuối dòng nối dòng |
| **`var`** (10) | Biến cục bộ có khởi tạo khi vế phải đã rõ kiểu, ví dụ `var byStatus = new HashMap<String, List<Long>>()`; tránh khi vế phải là method trả kiểu mơ hồ |
| **NPE có thông báo** (14, mặc định từ 15) | `c.address().city().length()` báo `Cannot invoke "Address.city()" because the return value of "Customer.address()" is null` |
| **Sequenced collections** (21) | `getFirst()`, `getLast()`, `reversed()` thay `list.get(list.size() - 1)`; cho `List`, `LinkedHashSet`, `Deque`; `firstEntry()`, `pollLastEntry()`, `putFirst()` cho `LinkedHashMap` |
| **String** (11, 12, 15) | `isBlank`, `strip`, `lines`, `repeat`; `indent`, `transform`; `formatted`. `strip` bỏ cả khoảng trắng Unicode, `trim` thì không |
| **`HttpClient`** (11) | HTTP/1.1, HTTP/2, sync/async; luôn đặt `connectTimeout` và `timeout`; `sendAsync` trả `CompletableFuture`, từ 21 là `AutoCloseable`; HTTP/3 từ JDK 26 (JEP 517). Xem [timeout và retry](/posts/timeout-retry-va-circuit-breaker) |
| **Virtual thread** (21) | Spring Boot 3.2+: `spring.threads.virtual.enabled=true`; thread rẻ cho việc I/O-bound |

```java
List<String> list = new ArrayList<>(List.of("a", "b", "c"));
list.getFirst() + list.getLast() + " " + list.reversed();        // ac [c, b, a]

LinkedHashMap<String, Integer> lhm = new LinkedHashMap<>();
lhm.put("x", 1); lhm.put("y", 2); lhm.put("z", 3);
lhm.firstEntry(); lhm.reversed();                                  // x=1, {z=3, y=2, x=1}
lhm.putFirst("w", 0); lhm.pollLastEntry();                         // {w=0, x=1, y=2, z=3}, rồi lấy ra z=3
List.of(1, 2).reversed().add(3);                                   // UnsupportedOperationException: view vẫn không sửa được

"   hi  ".strip();                                // "hi"   (trim() còn " hi ": em space không bị bỏ)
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
Đã chạy trên JDK 21. Server cục bộ chỉ nói HTTP/1.1 nên `version()` là `HTTP_1_1`. Trong Spring Boot thường dùng `RestClient`/`WebClient`; `HttpClient` hợp cho thư viện nhỏ, CLI, test không muốn thêm dependency.
::::

::::deep[Nâng cấp 8 → 17 → 21 → 25: chỗ hay vỡ và Spring Boot 4]
| # | Hay vỡ | Xử lý |
| --- | --- | --- |
| 1 | Module Java EE bị bỏ ở 11: JAXB (`javax.xml.bind`), `javax.annotation`, JAX-WS | Thêm dependency rõ ràng |
| 2 | Đóng nội bộ JDK ở 16/17: `InaccessibleObjectException` | Nâng thư viện; `--add-opens` chỉ là tạm |
| 3 | Spring Boot 3: Java 17, `javax.*` → `jakarta.*`, Hibernate 6 | Lên 2.7 trước, sửa hết deprecation |
| 4 | Mặc định UTF-8 từ 18 | Chỉ rõ charset khi đọc ghi file |
| 5 | Từ 9 mặc định G1 (Java 8 là Parallel GC) | Đo lại, đừng giữ cờ JVM cũ |
| 6 | Spring Boot 4: Jackson 3 (`tools.jackson`), Jakarta EE 11 | Lên 3.5 trước, sửa hết deprecation |
| 7 | JDK 24 tắt hẳn Security Manager | Bỏ `-Djava.security.manager` và code dựa vào nó |

:::til[Spring Boot 4 vẫn giữ baseline Java 17]{level=mid}
Spring Boot 4.0 (11/2025) cần Java 17+, Jakarta EE 11 và Jackson 3; bản 4.2 (11/2026) chạy được tới Java 27. Spring Boot 3.5 hết hỗ trợ miễn phí từ 6/2026, nên dự án mới nên chọn Boot 4 trên Java 25.
:::

- Thư viện cũ dùng reflection vào `sun.*` hoặc field private của JDK; cần nâng Lombok, Mockito, ByteBuddy, Jackson, plugin Maven.
- `javax.persistence`, `javax.validation`, `javax.servlet` đổi sang `jakarta.*`; Hibernate 6 đổi một số HQL, kiểu ID sinh. Sau 2.7 mới lên 3.
- UTF-8: code không chỉ rõ charset sẽ đổi hành vi nếu máy chủ dùng charset khác.
- GC đổi thì latency và footprint đổi. Xem [bộ nhớ ảo và JVM](/posts/bo-nho-ao-page-cache-va-jvm).
- Spring Boot 4 khuyến nghị LTS mới nhất; lên 17 là điều kiện cho cả hai thế hệ Spring Boot hiện tại.
::::

## 5. Làm việc với AI

**Ý chính:** AI chuyển POJO sang record và chuỗi `if` sang switch rất nhanh; phần bạn phải tự kiểm là entity, `default`, bất biến và hợp đồng JSON.

**Giao cho AI:** chạy recipe OpenRewrite `javax` → `jakarta`, chuyển DTO sang record, sinh switch đủ nhánh cho sealed type, viết test serialize/deserialize cho từng kiểu con.

**Tự kiểm trong code AI viết:**

- [ ] Không có record nào mang `@Entity`.
- [ ] Switch trên sealed type của mình không có `default`.
- [ ] Component `List`, `Map` được `List.copyOf`/`Map.copyOf` trong compact constructor; không có component mảng.
- [ ] Có `@JsonTypeInfo` với `Id.NAME` và tên type cố định, không `Id.CLASS`; có test JSON cho từng kiểu con.
- [ ] Không bật `--enable-preview` cho production.
- [ ] `--release` trong build khớp JDK chạy production; không còn `--add-opens` "tạm" quá một sprint.
- [ ] PR không gộp đổi JDK, đổi framework và refactor sang record làm một.

**Prompt mẫu:**

```text
Đây là package payment (Java 11, Spring Boot 2.7). Mục tiêu: Java 25, Spring Boot 4.
1. Liệt kê class nên thành record, class phải giữ nguyên (entity, có state đổi), kèm lý do.
2. Đề xuất sealed interface cho các kết quả nhiều dạng; chỉ ra mọi switch/if sẽ đổi.
3. Liệt kê thay đổi JSON: tên type, @JsonTypeInfo, chỗ serialize List ở top-level.
4. Chia thành các PR deploy và rollback độc lập.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt bản refactor AI viết, chọn kế hoạch nâng cấp, đọc sự cố sau khi nâng thư viện.

### Bài 1: Duyệt bản refactor `Discount` AI viết

Code cũ có class `Discount` với `String type` (`"PERCENT"`, `"FIXED"`, `"BUY_X_GET_Y"`, `"NONE"`) và bốn field nullable, rẽ nhánh bằng chuỗi `if (type.equals(...))`. AI viết lại bằng sealed + record, mô tả "an toàn, không đổi hành vi". Tìm lỗi và nêu test chứng minh.

```java
sealed interface Discount permits Percentage, FixedAmount, BuyXGetY, NoDiscount {}
record Percentage(int pct) implements Discount {}
static long total(Line line, Discount d) {
    long gross = line.unitPrice() * line.qty();
    return switch (d) {
        case Percentage(int pct) -> gross * (100 - pct) / 100;
        case FixedAmount(long amount) -> gross - amount;
        default -> gross;                         // "cho an toàn"
    };
}
```

::::deep[Lời giải Bài 1: bỏ default, validation ở nơi tạo object]
Ba lỗi:

- `default -> gross` nuốt `BuyXGetY`: khách mua 5 tặng theo nhóm 2+1 bị tính đủ 500.000 thay vì 400.000. Test: dòng hàng 100.000 × 5 với `BuyXGetY(2, 1)` phải ra 400.000. Bỏ `default` thì compiler bắt viết đủ nhánh.
- `Percentage` không validate: `pct = 150` cho giá âm. Validate trong compact constructor.
- `gross - amount` có thể âm: cần `Math.max(0, ...)`.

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

### Bài 2: Chọn kế hoạch nâng cấp

Service đơn hàng chạy Java 11, Spring Boot 2.5, Hibernate 5, có JAXB để đọc file XML của đối tác. AI đưa hai kế hoạch: (A) một PR lớn lên Java 25 + Spring Boot 4 + chuyển DTO sang record, "tiết kiệm một tháng"; (B) năm bước, mỗi bước một lần deploy. Chọn, giải thích, và nêu khi nào gộp bước được.

::::deep[Lời giải Bài 2: năm bước, mỗi bước một lần deploy]
Chọn **(B)**. Kế hoạch A trộn ba nguồn lỗi (JDK, framework, refactor); khi latency tăng hay JSON đổi, không biết bước nào gây ra và không rollback riêng được.

1. **Build và chạy trên JDK 25, vẫn target 11**: nâng plugin Maven, Lombok, Mockito; theo dõi GC và latency so với trước.
2. **Spring Boot 2.5 → 2.7**: sửa mọi deprecation (`WebSecurityConfigurerAdapter` → bean `SecurityFilterChain`), dùng `spring-boot-properties-migrator` để thấy property đổi tên.
3. **Spring Boot 3.5**: `javax.*` → `jakarta.*` (OpenRewrite có recipe), JAXB lên `jakarta.xml.bind`, kiểm tra query Hibernate 6. Test tích hợp với DB thật ([Testcontainers](/posts/test-spring-boot-slice-va-testcontainers)) là lưới an toàn chính.
4. **Spring Boot 4**: Jackson 3, Jakarta EE 11; test JSON của mọi API công khai. Đặt `release` = 25 khi chắc không cần quay về JDK cũ.
5. **Dùng tính năng mới dần**: DTO mới bằng record, kết quả nhiều dạng bằng sealed; virtual thread bật sau khi đo.

Mỗi bước rollback được độc lập. Đừng gộp "đổi JDK + đổi framework + refactor sang record" trong một PR. Gộp bước 1 và 2 được khi service nhỏ, có test tích hợp phủ tốt và deploy canary.
::::

### Bài 3: Đọc một sự cố

Sau khi BOM nâng thư viện `payments-api` từ 2.3 lên 2.4 (chỉ đổi dependency, không build lại module `checkout-core` đã đóng gói sẵn), 0,4% request checkout trả 500. Log: `java.lang.MatchException` tại `CheckoutMapper.toHttp`, kèm `Refunded[txId=...]`. Chẩn đoán, việc làm trong 15 phút tới, sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: `payments-api` 2.4 thêm `Refunded` vào `permits`. `checkout-core` biên dịch với 2.3 nên switch không có nhánh `Refunded`; JVM ném `MatchException` khi gặp kiểu con mới lúc chạy.
- 15 phút tới: ghim lại `payments-api` 2.3 trong BOM và deploy lại, hoặc rollback bản deploy.
- Sửa gốc: build lại `checkout-core` với 2.4 để compiler chỉ ra mọi switch thiếu nhánh, thêm nhánh `Refunded`. Với sealed type từ thư viện ngoài, bắt `MatchException` ở tầng biên và log rõ; trong CI, build lại mọi module khi đổi phiên bản thư viện chứa sealed type.
::::

## Ghi nhớ

- [ ] LTS 8, 11, 17, 21, 25; Spring Boot 4 cần 17, dự án mới chọn Java 25.
- [ ] Record: compact constructor chuẩn hoá, `List.copyOf`; làm DTO, không làm JPA entity.
- [ ] Sealed + record + switch không `default`: thêm trường hợp là lỗi biên dịch.
- [ ] Case cụ thể (`when`) đặt trước case chung; `null` cần `case null ->`.
- [ ] Jackson: cần `@JsonTypeInfo` và tên type cố định; `List` ở top-level mất `type`.
- [ ] Nâng 8 → 17 vỡ ở module Java EE, nội bộ JDK, `javax` → `jakarta`.
- [ ] Duyệt PR "hiện đại hoá" của AI theo checklist ở mục 5.

## Tham khảo

- [JDK 25](https://openjdk.org/projects/jdk/25/), [JDK 26](https://openjdk.org/projects/jdk/26/), [JDK 27](https://openjdk.org/projects/jdk/27/): danh sách JEP và lịch phát hành
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [Spring Boot system requirements](https://docs.spring.io/spring-boot/system-requirements.html)
- [jackson-databind PR #5025: tự nhận kiểu con từ sealed type](https://github.com/FasterXML/jackson-databind/pull/5025)
- [Oracle Java SE Support Roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html): Java 29 là LTS kế tiếp, dự kiến 9/2027
- [Spring Boot: các bản và thời hạn hỗ trợ](https://spring.io/projects/spring-boot#support)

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
