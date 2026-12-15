---
title: "Java 17, 21 và 25 cho backend: record, sealed, pattern matching và những gì đáng nâng cấp"
description: "Vì sao code Java 8 chạy trên JDK mới vẫn sinh bug 'quên trạng thái mới'; record làm DTO với Jackson (và vì sao không làm JPA entity), sealed interface, switch pattern không default, những gì Java 25 LTS thêm, kế hoạch nâng cấp lên Spring Boot 4 và cách duyệt code AI viết bằng Java hiện đại."
date: 2026-11-18
area: java-core
level: mid
access: pro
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
- **Record** làm DTO và value object; shallow immutable, **không** làm JPA entity.
- **Sealed** + switch pattern không `default`: thêm kiểu con là **lỗi biên dịch**, không phải bug production.
- Từ JDK 24, `synchronized` không còn ghim virtual thread.
- JSON đa hình vẫn cần `@JsonTypeInfo`; `List` ở top-level mất field `type`.

**Đọc tiếp nếu:** team bạn còn viết POJO 60 dòng và chuỗi `if instanceof`, đang lên kế hoạch nâng Java, hoặc sắp duyệt PR "hiện đại hoá" do AI viết.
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

### Record: dữ liệu immutable một dòng
Record sinh sẵn constructor, accessor, `equals`, `hashCode`, `toString`. Kiểm tra và normalize đặt trong **compact constructor**, chạy trước khi gán field.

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
Immutable chỉ là **nông**: component `List` cần `List.copyOf`. Hibernate cần constructor rỗng và class không `final`, nên record **không làm entity**.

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

## 1. Vấn đề

Service thanh toán lưu kết quả bằng một class có `String status` và năm field nullable. Team thêm trạng thái `REFUNDED`; chuỗi `if` có nhánh `else` trả "paid". Ba tuần sau, **37 giao dịch** đã hoàn tiền vẫn hiện "đã thanh toán". Mọi test xanh, compiler không báo gì.

## 2. Ý chính

Khi tập trường hợp chỉ nằm trong đầu người viết (chuỗi, cờ, field nullable), compiler không biết còn thiếu nhánh nào. Khai báo tập đó trong kiểu thì thiếu nhánh thành lỗi biên dịch.

| Cách mô hình | Thêm trạng thái mới thì |
| --- | --- |
| `String status` + field nullable | không ai báo; `else` nuốt trạng thái mới |
| `enum` + `switch` có `default` | biên dịch được, trạng thái mới vào `default` |
| Sealed + switch không `default` | mọi chỗ chưa xử lý là lỗi biên dịch |

Kotlin có `sealed class` và `when`, TypeScript có discriminated union kèm kiểm tra `never`, Rust có `match` bắt buộc đủ nhánh.

### 2.1 Chọn công cụ nào?

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Record | DTO, message Kafka, `@ConfigurationProperties`, value object (`Money`) | JPA `@Entity`, object có state đổi |
| Enum | mọi trường hợp cùng hình dạng | mỗi trường hợp có field khác nhau |
| Sealed + record | kết quả nhiều dạng, sự kiện domain | điểm mở rộng cho plugin bên ngoài |
| Switch không `default` | sealed type service tự sở hữu | kiểu từ thư viện ngoài có thể thêm kiểu con |
| Virtual thread (21+) | việc chờ I/O | việc thuần CPU |

Record không làm JPA entity được: không có constructor không tham số, field `final`, Hibernate cần proxy và dirty checking. Record **shallow immutable**: field `List` vẫn sửa được bên trong, nên copy bằng `List.copyOf` trong constructor.

Nâng cấp theo thứ tự: JDK → framework → tính năng mới, mỗi bước một lần deploy quay lại được.

## 3. Trong Java

Bốn kiểu kết quả, mỗi kiểu dữ liệu riêng; map sang HTTP bằng switch không `default`.

```java
sealed interface PaymentResult permits Approved, Declined, RequiresAction, Failed {}
record Approved(String txId, Money charged) implements PaymentResult {}
record Declined(DeclineReason reason, String message) implements PaymentResult {}
record RequiresAction(String redirectUrl) implements PaymentResult {}          // 3-D Secure
record Failed(String provider, boolean retryable) implements PaymentResult {}

static int toStatus(PaymentResult r) {
    return switch (r) {
        case Approved a -> 200;
        case Declined(var reason, var msg) when reason == DeclineReason.FRAUD_SUSPECTED -> 403;
        case Declined d -> 402;
        case RequiresAction ra -> 202;
        case Failed f when f.retryable() -> 503;
        case Failed f -> 502;
    };   // không default
}
// Thêm Refunded vào permits: "the switch expression does not cover all possible input values"
```

Case cụ thể (`when`) đặt trước case chung; `null` vẫn ném `NullPointerException` trừ khi có `case null ->`. C# có record và switch expression nhưng chỉ cảnh báo khi thiếu nhánh.

::::deep[JSON đa hình và tính năng Java 21–25 đáng dùng]
- JSON đa hình với sealed cần `@JsonTypeInfo(use = Id.NAME, property = "type")`. Jackson 2 còn cần `@JsonSubTypes`, thiếu thì đọc ném `InvalidTypeIdException`; Jackson 3 (Spring Boot 4) tự đọc `permits`. Ở cả hai, `List<PaymentResult>` ở top-level đưa thẳng cho `ObjectMapper` **mất** `type` do type erasure: bọc trong `record Page(List<PaymentResult> items)` hoặc dùng `writerFor(new TypeReference<List<PaymentResult>>() {})`.
- **Sequenced collections** (21): `getFirst()`, `getLast()`, `reversed()` thay `list.get(list.size() - 1)`.
- **Text block** (15) cho SQL, JSON trong test; **helpful NPE** (14) ghi tên biến null.
- **Constructor linh hoạt** (25): kiểm tra tham số trước `super(...)`, chưa dùng `this`.
- **Scoped value** (25): thay `ThreadLocal` cho context immutable theo request, hợp với virtual thread.
- **Compact source file** (25): `void main()` không cần class bao ngoài, cho script và học.
::::

## 4. Làm việc với AI

**Giao cho AI:** chuyển POJO sang record, chuỗi `if instanceof` sang switch pattern, sinh test cho từng kiểu con.

**Tự kiểm trong code AI viết:**

- [ ] Switch trên sealed type của service không có `default`.
- [ ] Không có record làm `@Entity`.
- [ ] Record chứa collection copy bằng `List.copyOf`, `Map.copyOf` trong constructor.
- [ ] JSON đa hình có `@JsonTypeInfo`; không serialize `List` sealed ở top-level.
- [ ] PR nâng JDK tách riêng khỏi PR đổi code sang tính năng mới.

## 5. Bài tập

### Bài 1: Duyệt PR "hiện đại hoá"

AI đổi chuỗi `if instanceof` sang switch pattern, mô tả "an toàn hơn, thêm `default` cho chắc". Đánh giá và sửa.

```java
return switch (r) {
    case Approved a -> 200;
    case Declined d -> 402;
    default -> 500;
};
```

::::deep[Lời giải Bài 1]
`default` mở lại tập đóng: `RequiresAction` và `Failed` lặng lẽ thành 500, và kiểu con thêm sau cũng vậy. Đây đúng là lỗi `REFUNDED` ở mục 1, chỉ đổi cú pháp.

Test: sinh một instance mỗi kiểu con (hoặc `@MethodSource` duyệt `permits` qua `PaymentResult.class.getPermittedSubclasses()`) và assert status mong muốn: `RequiresAction` ra 500 thay vì 202.

Sửa: bỏ `default`, viết đủ bốn case. Thêm kiểu con sau này thì compiler chỉ ra mọi chỗ cần sửa.
::::

### Bài 2: Đọc sự cố JSON mất kiểu

Sau khi chuyển kết quả sang sealed, endpoint `GET /payments` trả `[{"txId":"t1","charged":...}]`; client Kotlin báo `missing type id property 'type'`. Endpoint `GET /payments/{id}` thì vẫn có `"type":"Approved"`. Handler danh sách tự dựng body bằng `objectMapper.writeValueAsString(results)` để cache JSON. Chẩn đoán, sửa.

::::deep[Lời giải Bài 2]
**Chẩn đoán:** `writeValueAsString(list)` chỉ thấy class lúc chạy là `ArrayList`. Do type erasure, Jackson coi phần tử là `Object` nên không áp `@JsonTypeInfo` cho từng phần tử. Một object đơn có class lúc chạy là `Approved`, thừa hưởng annotation nên có `type`. (Handler Spring MVC trả thẳng `List<PaymentResult>` thì không sao: Spring đưa kiểu generic đã khai báo cho Jackson.)

**Sửa:** serialize bằng `objectMapper.writerFor(new TypeReference<List<PaymentResult>>() {})`, giữ nguyên shape response; hoặc bọc trong `record PaymentPage(List<PaymentResult> items)`, field có kiểu generic đầy đủ (đổi shape là breaking change: báo client hoặc thêm version). Thêm test serialize danh sách và assert mỗi phần tử có `type`.
::::

## Tóm tắt

- LTS: 17, 21, 25; Spring Boot 4 cần Java 17+.
- Record cho DTO và value object, không cho JPA entity; shallow immutable.
- Sealed + switch không `default`: thêm kiểu con là lỗi biên dịch.
- JSON đa hình cần `@JsonTypeInfo`; `List` ở top-level mất `type`.
- Nâng JDK trước, framework sau, tính năng mới sau cùng.

Đọc thêm: [Enum trong Java](/posts/enum-va-nested-class).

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
