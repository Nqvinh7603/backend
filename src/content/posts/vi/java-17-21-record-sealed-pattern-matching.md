---
title: "Java 17, 21 và 25 cho backend: record, sealed, pattern matching và những gì đáng nâng cấp"
description: "Thêm trạng thái hoàn tiền, test vẫn xanh, và ba tuần sau 37 giao dịch hiện sai. Với record, sealed và switch của Java mới, chỗ bị quên thành lỗi biên dịch. Kèm cách nâng từ Java 8 lên 25 mà không dồn hết vào một lần deploy."
date: 2026-11-18
area: java-core
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [java-21, record, sealed-class, pattern-matching, java-migration]
---

:::summary
Khai báo các trường hợp bằng sealed interface và viết switch không có `default`, thì thêm một trường hợp mới là compiler chỉ ra mọi chỗ chưa xử lý. Record hợp với DTO và các giá trị như số tiền, nhưng không làm JPA entity được. Muốn lên Java 25 thì nâng JDK trước, framework sau, còn cú pháp mới để dùng dần.
:::

::::sheet
### Tính năng mới từ Java 8 đến Java 25
Spring Boot 3 và 4 cần Java 17 trở lên, virtual thread cần Java 21, còn Java 25 là LTS mới nhất.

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

### Khai báo dữ liệu immutable bằng record
Record sinh sẵn constructor, accessor, `equals`, `hashCode`, `toString`. Code kiểm tra và chuẩn hoá đặt trong **compact constructor**, chạy trước khi gán field.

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

### Dùng record cho DTO, không dùng cho JPA entity
Hibernate cần constructor rỗng và class không `final`, nên record không làm entity được. Component kiểu `List` vẫn sửa được từ ngoài, nên cần `List.copyOf`.

```mermaid
flowchart TD
  Q1{"Là JPA @Entity?"} -- "có" --> C["class thường"]
  Q1 -- "không" --> Q2{"State đổi sau khi tạo?"}
  Q2 -- "có" --> C
  Q2 -- "không" --> R["record: DTO, Money, projection"]
  R -- "có component List" --> LC["List.copyOf"]
  R -- "lỗi người dùng nhập" --> BV["Bean Validation"]
```

### Sealed interface giới hạn các kiểu con
**Sealed interface** ghi `permits A, B` để chỉ các kiểu này được implement. Mỗi kiểu con phải `final` (record sẵn final), `sealed` hoặc `non-sealed`.

```mermaid
flowchart TD
  P["sealed interface PaymentResult"] -- "permits" --> A["Approved: txId, charged"]
  P --> D["Declined: reason, message"]
  P --> R["RequiresAction: redirectUrl"]
  P --> F["Failed: provider, retryable"]
  D -- "reason" --> E["enum DeclineReason"]
```

### Switch trên sealed type không cần default
Compiler kiểm tra switch đã đủ trường hợp chưa (**exhaustive**). Thêm `Refunded` vào `permits` thì mọi switch chưa xử lý nó đều báo lỗi biên dịch.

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

### Nâng cấp từ Java 8 lên Java 25
Lỗi thường đến từ thư viện cũ và việc đổi `javax` sang `jakarta`. Nâng JDK trước, framework sau, rồi mới dùng tính năng mới.

```mermaid
flowchart TD
  A["Java 8"] -- "thêm JAXB, nâng Lombok, Mockito" --> B["chạy trên JDK 17"]
  B -- "sửa hết deprecation" --> C["Spring Boot 2.7"]
  C -- "javax → jakarta, Hibernate 6" --> D["Spring Boot 3.5"]
  D -- "Jackson 3, Jakarta EE 11" --> D4["Spring Boot 4"]
  D4 -- "dùng dần" --> E["Java 25: record, sealed, switch"]
```

### Ghi nhớ
- Các bản LTS là 8, 11, 17, 21, 25.
- Record hợp với DTO, không hợp với JPA entity.
- Switch trên sealed type không `default` mà thiếu case thì không biên dịch được.
- Case cụ thể (có `when`) đặt trước case chung.
### Điểm phỏng vấn
- Vì sao record không làm entity được? → Hibernate cần constructor rỗng, gán lại field và tạo lớp con.
- Sealed dùng để làm gì? → Giới hạn các kiểu con để compiler kiểm tra đủ case.
- Nâng từ 8 lên 17 hay lỗi ở đâu? → Module Java EE bị gỡ, thư viện cũ dùng API nội bộ của JDK.
### Lỗi thường gặp
- Viết `default` trong switch trên sealed type, làm mất kiểm tra đủ case.
- Ghi `List<Result>` ra JSON thẳng bằng `ObjectMapper`, làm mất trường `type`.
- Dùng `--add-opens` lâu dài thay vì nâng thư viện cũ.
::::

Service thanh toán giữ kết quả trong một class có `String status` và năm field, field nào không dùng thì `null`. Một ngày team thêm trạng thái `REFUNDED`. Chỗ hiển thị là một chuỗi `if` có nhánh `else` trả về "đã thanh toán", nên ba tuần sau mới có người thấy 37 giao dịch hoàn tiền vẫn hiện "đã thanh toán". Compiler không báo gì, vì với nó `status` là một chuỗi bất kỳ.

## Khai báo các trường hợp bằng sealed interface và switch

**Khai báo các trường hợp bằng `sealed`, compiler sẽ chỉ ra mọi `switch` chưa xử lý khi bạn thêm trường hợp mới.**

`sealed` có từ Java 17. `switch` theo kiểu, lấy luôn dữ liệu bên trong, có từ Java 21:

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

- Đừng thêm `default`. Có nó thì kiểu mới rơi vào `default`, giống `REFUNDED` rơi vào `else`.
- Nhánh có `when` phải đứng trước nhánh chung của cùng kiểu, đảo lại là lỗi biên dịch.
- `r` bằng `null` thì `switch` vẫn ném `NullPointerException`, trừ khi có `case null`.

Các trường hợp chỉ khác nhau cái tên thì [enum](https://steelreed.com/posts/enum-va-nested-class/) gọn hơn. Người ngoài team cần tự thêm kiểu thì đừng dùng sealed, vì `permits` chặn họ.

## Dùng record cho DTO, không dùng cho JPA entity

**Record hợp với DTO và giá trị như `Money`, còn JPA entity thì vẫn phải viết bằng class thường.**

Record tự có constructor, `equals`, `hashCode` và `toString`. Hibernate cần ba thứ mà record không cho phép:

- Constructor rỗng.
- Gán lại field sau khi tạo object.
- Sinh lớp con để chỉ tải dữ liệu khi dùng tới (lazy loading).

Record chỉ chặn gán lại field. Field là `List` thì nơi khác vẫn `add` vào được, nên chép lại bằng `List.copyOf` trong constructor.

## Ghi tên kiểu con vào JSON bằng @JsonTypeInfo

**JSON không cho biết object thuộc kiểu con nào, nên thêm trường `type` và coi tên trong đó là một phần của API.**

Nhìn `{"txId":"t1"}`, client không biết đó là `Approved`. Đặt `@JsonTypeInfo(use = Id.NAME, property = "type")` lên interface thì Jackson ghi thêm trường `type`.

- Jackson 2: phải liệt kê các kiểu con bằng `@JsonSubTypes`.
- Jackson 3 (đi cùng Spring Boot 4): tự đọc từ `permits`.

Đổi tên class mà không giữ tên cũ trong JSON thì client sẽ lỗi.

## Nâng cấp lên Java 25 theo ba bước

**Đổi JDK, đổi framework và đổi cú pháp là ba lần deploy riêng, để lúc hỏng biết do bước nào và rollback được.**

1. Chỉ đổi JDK, giữ nguyên code. Lỗi thường do bản cũ của Lombok, Mockito, hoặc thư viện dùng API nội bộ của JDK.
2. Nâng framework. Tốn công nhất là đổi `javax` sang `jakarta` khi lên Spring Boot 3.
3. Dùng dần record và sealed ở những chỗ đang sửa.

Nên đi thẳng tới Java 25, bản LTS mới nhất, vì từ JDK 24 virtual thread chờ trong `synchronized` không còn giữ một thread của hệ điều hành. Trên 21, một thư viện cũ dùng `synchronized` quanh lời gọi mạng có thể làm nghẽn cả service.

Java 27 không phải LTS, dùng nó thì sáu tháng phải nâng một lần. Spring Boot 4 chỉ đòi Java 17 trở lên, còn cú pháp trong bài cần 21.

## Bài tập

### Bài 1: Duyệt PR thêm default vào switch trên sealed type

AI đổi một chuỗi `if instanceof` sang switch, ghi "an toàn hơn, thêm `default` cho chắc". Bạn duyệt PR này. Nó sai ở đâu, và test nào cho thấy điều đó?

```java
return switch (r) {
    case Approved a -> 200;
    case Declined d -> 402;
    default -> 500;
};
```

::::deep[Lời giải Bài 1]
`RequiresAction` và `Failed` đang rơi vào `default` và thành 500. Khách cần xác thực 3-D Secure thì nhận một trang lỗi. Kiểu nào thêm sau này cũng rơi vào đó, tức là lỗi `REFUNDED` lặp lại với cú pháp mới.

Test: tạo một object cho mỗi kiểu con rồi kiểm mã trả về, `RequiresAction` phải ra 202. Muốn test tự biết khi có kiểu mới thì duyệt `PaymentResult.class.getPermittedSubclasses()` và cho test fail nếu có kiểu chưa có dữ liệu mẫu.

Sửa: bỏ `default`, viết đủ bốn kiểu.
::::

### Bài 2: JSON của danh sách thiếu trường type

Sau khi chuyển sang sealed, `GET /payments` trả `[{"txId":"t1","charged":...}]` và client Kotlin báo `missing type id property 'type'`. Trong khi đó `GET /payments/{id}` vẫn có `"type":"Approved"`. Handler của danh sách tự dựng body bằng `objectMapper.writeValueAsString(results)` để cache lại chuỗi JSON. Vì sao một chỗ có, một chỗ không, và sửa thế nào?

::::deep[Lời giải Bài 2]
Đưa cho Jackson một `ArrayList`, nó không biết bên trong là `PaymentResult`, vì phần trong dấu `<>` đã bị xoá lúc biên dịch. Nó coi phần tử là `Object` nên không ghi `type`. Đưa một object `Approved` thì khác: class đó thừa hưởng annotation từ interface nên có đủ.

Handler trả thẳng `List<PaymentResult>` cho Spring MVC thì không gặp lỗi này, vì Spring đọc kiểu trả về của method rồi đưa cho Jackson.

Sửa bằng `objectMapper.writerFor(new TypeReference<List<PaymentResult>>() {})`, JSON giữ nguyên hình dạng. Bọc list vào một record `PaymentPage` cũng được, nhưng khi đó JSON đổi hình dạng và client phải sửa theo. Thêm một test ghi danh sách ra JSON và kiểm phần tử nào cũng có `type`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| compact constructor | /kəmˈpækt kənˈstrʌktər/ | constructor rút gọn của record | "I normalise the scale in the compact constructor." |
| sealed hierarchy | /siːld ˈhaɪərɑːrki/ | cây kế thừa đóng | "A sealed hierarchy lets the compiler check every case." |
| exhaustive | /ɪɡˈzɔːstɪv/ | đủ mọi trường hợp | "The switch is exhaustive, so there's no default branch." |
| record pattern | /ˈrekərd ˈpætərn/ | pattern tách component | "A record pattern deconstructs the result right in the case label." |
| guard | /ɡɑːrd/ | điều kiện `when` | "I use a guard to split fraud declines from normal declines." |
| dominated case | /ˈdɑːmɪneɪtɪd keɪs/ | case không bao giờ được chạy vì case đứng trước đã khớp hết | "The compiler rejects a dominated case label." |
| LTS release | /ˌel tiː ˈes rɪˈliːs/ | bản hỗ trợ dài hạn | "We only run LTS releases in production." |
| strong encapsulation | /strɔːŋ ɪnˌkæpsjuˈleɪʃn/ | đóng nội bộ JDK | "Old libraries broke because of strong encapsulation in Java 17." |
| namespace migration | /ˈneɪmspeɪs maɪˈɡreɪʃn/ | đổi tên package | "The javax to jakarta namespace migration was the biggest change." |
| polymorphic JSON | /ˌpɑːliˈmɔːrfɪk ˈdʒeɪsən/ | JSON nhiều kiểu con | "Polymorphic JSON still needs explicit subtype names." |
