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

Service thanh toán giữ kết quả trong một class có `String status` và năm field, field nào không dùng tới thì để `null`. Một ngày team thêm trạng thái `REFUNDED`. Ở chỗ hiển thị có một chuỗi `if`, nhánh `else` cuối cùng trả về "đã thanh toán". Ba tuần sau mới có người để ý: 37 giao dịch đã hoàn tiền vẫn hiện "đã thanh toán".

Không test nào đỏ, vì không ai viết test cho trạng thái chưa từng có. Compiler cũng im, vì với nó `status` là một chuỗi bất kỳ. Danh sách các trạng thái chỉ nằm trong đầu người viết.

## Cho compiler biết có những trường hợp nào

Từ Java 17, bạn viết được danh sách đó vào code bằng `sealed`. Mỗi kết quả là một kiểu riêng, chỉ mang dữ liệu nó cần:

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

Chữ `permits` nói rằng chỉ bốn kiểu này được là `PaymentResult`. `switch` ở dưới, dạng dùng được từ Java 21, xét theo kiểu và lấy luôn dữ liệu bên trong ra. Vì compiler biết đủ bốn kiểu nên nó không đòi `default`. Thêm `Refunded` vào thì mọi `switch` chưa xử lý đều không biên dịch được, và bạn có ngay danh sách những chỗ phải sửa.

Cả cái lợi đó mất đi nếu bạn thêm `default` cho yên tâm. Kiểu mới sẽ chui vào đấy, y như nhánh `else` ở đầu bài.

Hai điều nhỏ khi viết. Nhánh có `when` phải đứng trước nhánh chung của cùng kiểu, đảo lại là compiler báo lỗi. Và `r` bằng `null` thì `switch` vẫn ném `NullPointerException`, trừ khi có `case null`.

Đừng dùng sealed cho mọi thứ. Các trường hợp chỉ khác nhau cái tên thì [enum](https://steelreed.com/posts/enum-va-nested-class/) gọn hơn. Còn nếu người ngoài team cần tự thêm kiểu của họ, như một hệ plugin, thì đóng danh sách lại là sai mục đích.

## Record hợp với dữ liệu đi qua, không hợp với entity

Mấy dòng `record` ở trên tự có constructor, `equals`, `hashCode` và `toString`. Mình dùng nó cho DTO, message Kafka, class cấu hình, và những giá trị như `Money`.

Thấy gọn rồi đem làm JPA entity thì vướng. Hibernate cần một constructor rỗng, cần gán lại field sau khi tạo, và cần sinh lớp con để tải dữ liệu chậm. Record không cho cả ba, nên entity cứ để class thường.

Record cũng chỉ khoá lớp ngoài. Field `List` bên trong vẫn bị người khác `add` vào được, nên hãy chép lại bằng `List.copyOf` trong constructor.

## Ra tới JSON thì phải ghi tên kiểu

`{"txId":"t1"}` thì ai biết đó là `Approved`. Đặt `@JsonTypeInfo(use = Id.NAME, property = "type")` lên interface, Jackson sẽ ghi thêm trường `type`. Với Jackson 2 bạn còn phải liệt kê các kiểu con bằng `@JsonSubTypes`. Jackson 3, đi cùng Spring Boot 4, tự đọc được từ `permits`.

Tên trong trường `type` từ đó là một phần của API. Đổi tên class mà quên giữ tên cũ thì client vỡ.

## Lên Java 25 theo ba chặng

Java 25 là bản LTS mới nhất. Java 27 mới hơn nhưng không phải LTS, chạy nó thì cứ sáu tháng lại phải nâng. Spring Boot 4 chỉ đòi Java 17 trở lên, và phần cú pháp trong bài này cần 21.

Mình đi theo ba chặng, mỗi chặng một lần deploy lùi lại được. Đầu tiên chỉ đổi JDK, giữ nguyên code. Chỗ vỡ thường là thư viện cũ như Lombok, Mockito, hoặc thư viện chọc vào bên trong JDK. Sau đó mới tới framework, và phần mệt nhất là đổi `javax` sang `jakarta` khi lên Spring Boot 3. Cuối cùng mới tới record và sealed, dùng dần ở những chỗ đang sửa. Gộp cả ba vào một PR thì lúc hỏng không biết do cái nào.

Có một lý do để đi thẳng tới 25 mà không dừng ở 21: từ JDK 24, virtual thread chờ bên trong `synchronized` không còn giữ chặt thread thật của hệ điều hành. Trên 21, một thư viện cũ dùng `synchronized` quanh lời gọi mạng có thể làm nghẽn cả service.

## Bài tập

### Bài 1: Thêm default cho chắc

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

Test: tạo một object cho mỗi kiểu con rồi kiểm mã trả về, `RequiresAction` phải ra 202. Muốn test tự biết khi có kiểu mới thì duyệt `PaymentResult.class.getPermittedSubclasses()` và báo đỏ nếu thiếu dữ liệu mẫu cho kiểu nào.

Sửa: bỏ `default`, viết đủ bốn kiểu.
::::

### Bài 2: Danh sách mất trường type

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
| dominated case | /ˈdɑːmɪneɪtɪd keɪs/ | case bị case trước nuốt | "The compiler rejects a dominated case label." |
| LTS release | /ˌel tiː ˈes rɪˈliːs/ | bản hỗ trợ dài hạn | "We only run LTS releases in production." |
| strong encapsulation | /strɔːŋ ɪnˌkæpsjuˈleɪʃn/ | đóng nội bộ JDK | "Old libraries broke because of strong encapsulation in Java 17." |
| namespace migration | /ˈneɪmspeɪs maɪˈɡreɪʃn/ | đổi tên package | "The javax to jakarta namespace migration was the biggest change." |
| polymorphic JSON | /ˌpɑːliˈmɔːrfɪk ˈdʒeɪsən/ | JSON nhiều kiểu con | "Polymorphic JSON still needs explicit subtype names." |
