---
title: "IoC và Dependency Injection: Spring container hoạt động thế nào"
description: "Test một class thanh toán mất 40 giây và gọi thật sang Momo, vì class đó tự new cổng thanh toán bên trong. Sửa bằng constructor, rồi xem Spring tạo và nối các object ra sao, và những chỗ người mới hay vấp."
date: 2026-11-17
area: spring
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [dependency-injection, constructor-injection, bean-lifecycle, bean-scope, spring-proxy, circular-dependency]
---

:::summary
Class cần gì thì nhận qua constructor, đừng tự `new` bên trong. Nhờ vậy test đưa được bản giả vào, còn lúc chạy thật thì Spring tạo các object và nối chúng lại. Mỗi object như thế mặc định chỉ có một cái cho cả ứng dụng, nên đừng cất dữ liệu của từng request trong field.
:::

::::sheet
### IoC và Dependency Injection
**IoC** là nguyên lý giao việc tạo và nối object cho framework. **DI** là cách thực hiện, object nhận dependency từ bên ngoài và không tự `new`.

```java
// Tight coupling: tự new class cụ thể
class ReportService { Repo repo = new MySqlRepo(); }

// DI: nhận interface từ bên ngoài
class ReportService {
    private final Repo repo;
    ReportService(Repo repo) { this.repo = repo; }
}
```

### Bean và ApplicationContext
Bean là object do container (`ApplicationContext`) tạo và quản lý. Singleton bean được tạo lúc khởi động, nên cấu hình sai bị báo ngay.

- Class tự viết gắn `@Service`, `@Repository`, `@Controller`
- Class thư viện tạo bằng method `@Bean` trong `@Configuration`
- `@Repository` đổi exception JDBC/JPA sang loại của Spring
- Spring chỉ quét package của class main và package con

### Ưu tiên constructor injection
Inject qua constructor thì field để `final` được, test chỉ cần `new`, và phụ thuộc vòng bị báo lúc khởi động.

| Cách | Field `final` | Test không cần Spring |
| --- | --- | --- |
| Field | Không | Khó, phải dùng reflection |
| Constructor | Có | Dễ |
| Setter | Không | Dễ, hợp với dependency tuỳ chọn |

### Bean scope và thread safety
Mặc định bean là **singleton** dùng chung cho mọi thread, nên phải stateless. Prototype tạo object mới mỗi lần lấy bean.

- Giữ dữ liệu request trong field gây race condition
- Prototype inject vào singleton chỉ được tạo một lần
- Cần object mới mỗi lần thì dùng `ObjectProvider`
- DTO và entity không phải bean

### Spring proxy và self-invocation
`@Transactional`, `@Async`, `@Cacheable` chạy qua **proxy** bọc ngoài bean. Gọi `this.method()` trong cùng class không qua proxy, nên annotation bị bỏ qua.

```mermaid
flowchart TD
  C["Controller"] --> P["Proxy: mở transaction"]
  P --> T["Bean thật: placeOrder()"]
  T -->|"this.audit()"| A["audit(): không qua proxy, annotation bị bỏ qua"]
```

### Ghi nhớ
- IoC là nguyên lý, DI là một cách thực hiện.
- Mặc định dùng constructor injection với field `final`.
- Singleton bean phải stateless.
- Gặp circular dependency thì nên thiết kế lại.
### Điểm phỏng vấn
- IoC khác DI thế nào? → IoC là nguyên lý, DI là cách thực hiện.
- Vì sao `@Transactional` không chạy? → Lời gọi trong cùng class không qua proxy.
- Hai bean cùng interface thì sao? → `@Primary` đặt mặc định, `@Qualifier` chọn theo tên.
### Lỗi thường gặp
- Dùng `@RequiredArgsConstructor` nhưng field không `final`, nên bị `null`.
- Đặt `@Transactional` trên method private hoặc final, proxy CGLIB bỏ qua.
- Khai báo class bằng cả `@Service` và `@Bean`, sinh hai bean.
::::

::::lab
**Nhiệm vụ:** Thêm phí chuyển tiền cho MiniWallet (Phase 1, `wallet-service`): có hai bean `FeePolicy` để Spring báo lỗi lúc khởi động, rồi chọn bean bằng cấu hình.

**Tự viết:** `FeePolicy`, `FlatFeePolicy`, `PercentFeePolicy`, `FeeQuoteService`, unit test · **Được nhờ agent:** endpoint `GET /transfers/fee`, khung test tích hợp.

1. Tạo interface `FeePolicy` (`name()`, `feeFor(amount)`) ở `domain/` và hai `@Component` ở `application/`: phí cố định 2.00 và phí 1%.
2. Đưa `FeePolicy` vào constructor của `FeeQuoteService`, trả phí và tổng tiền trừ; chạy `make test`: context không lên.
3. Đọc thông báo lỗi, sửa bằng `@ConditionalOnProperty(name = "wallet.fee.policy")`, flat là mặc định (`matchIfMissing = true`).
4. Viết unit test không có Spring: `new FeeQuoteService(new PercentFeePolicy())`, số tiền 250.00 phải ra phí 2.50.
5. Chạy test tích hợp có và không có `wallet.fee.policy=percent`, gọi `/transfers/fee?amount=250.00` và in body.

### Kết quả phải thấy
```text
Parameter 0 of constructor in miniwallet.service.application.FeeQuoteService required a single bean, but 2 were found:
  - flatFeePolicy: defined in file [.../FlatFeePolicy.class]
  - percentFeePolicy: defined in file [.../PercentFeePolicy.class]
default: {"amount":250.00,"fee":2.00,"totalDebit":252.00,"policy":"flat"}
percent: {"amount":250.00,"fee":2.50,"totalDebit":252.50,"policy":"percent"}
```

### Thử phá
Đổi sang field injection (`@Autowired private FeePolicy policy;`) rồi trong test gọi `new FeeQuoteService()`. Mình nhận `NullPointerException: Cannot invoke "miniwallet.service.domain.FeePolicy.feeFor(java.math.BigDecimal)" because "this.policy" is null`: không có Spring thì không ai gán field.

### Agent hỏi lại bạn
- `@Primary`, `@Qualifier`, `@ConditionalOnProperty`: khi nào dùng cái nào?
- Muốn chọn phí theo từng khách (VIP) lúc chạy thì inject gì?
- Vì sao constructor injection làm circular dependency lộ ra ngay lúc khởi động?
::::

```java
@Service
class CheckoutService {
    private final MomoGateway gateway = new MomoGateway();
    PaymentResult checkout(Order order) { return gateway.pay(order); }
}
```

Bạn viết test cho `checkout`. Test phải bật cả ứng dụng, mất 40 giây, rồi gửi một giao dịch 10.000 đồng sang môi trường thử của Momo. Hôm nào bên đó bảo trì thì test đỏ, dù code của bạn không đổi chữ nào. Tuần sau cần thêm VNPay, lại phải mở chính class này ra sửa.

Nguyên nhân là chữ `new` ở dòng thứ ba. Class đã tự chọn cổng thanh toán, và bên ngoài không có chỗ nào để đưa cái khác vào.

## Nhận dependency qua constructor

```java
interface PaymentGateway { PaymentResult pay(Order order); }

@Service
class CheckoutService {
    private final PaymentGateway gateway;
    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; }
    PaymentResult checkout(Order order) { return gateway.pay(order); }
}

// trong unit test
var checkout = new CheckoutService(order -> PaymentResult.ok());
assertTrue(checkout.checkout(order).isSuccess());   // dưới 1 ms
```

`PaymentGateway` là interface, chỉ cam kết rằng có method `pay`. `CheckoutService` biết chừng đó là đủ. Thứ mà một class cần để làm việc gọi là dependency, và đưa nó từ ngoài vào như thế này gọi là dependency injection (DI). Trong test, bản giả là một lambda luôn trả lời "thành công", không cần Spring, không ra mạng.

Bạn sẽ còn gặp kiểu ghi `@Autowired` ngay trên field. Nó chạy được, nhưng field không để `final` được và test lại mất chỗ đưa bản giả vào. Cứ dùng constructor. Class có một constructor thì khỏi ghi `@Autowired`. Nếu constructor dài tới bảy, tám tham số thì class đang làm quá nhiều việc, nên tách ra.

## Spring container tạo và nối các bean

Khi ứng dụng chạy thật, Spring là bên gọi `new`. Lúc khởi động, Spring tìm các class có `@Service`, `@Repository`, `@Controller` hay `@Component`, xem constructor của chúng cần gì, rồi tạo và nối lại. Object do Spring tạo và giữ gọi là bean. Chỗ giữ chúng là `ApplicationContext`, hay được gọi là container. Trước đây class của bạn quyết định tạo gì, giờ framework làm việc đó, nên người ta gọi ý tưởng này là đảo ngược quyền điều khiển (inversion of control, IoC). DI là cách hiện thực nó.

```mermaid
flowchart LR
  C["Class khai báo: cần PaymentGateway"] --> K["Container: ApplicationContext"]
  K --> B["Tạo bean, inject qua constructor"]
  B --> P["Bọc proxy: @Transactional, @Async"]
  C --> T["Unit test: new CheckoutService(fake)"]
```

Class của thư viện thì bạn không gắn `@Service` lên được. Khi đó viết một method `@Bean` và tự tạo trong đó:

```java
@Configuration
class PaymentConfig {
    @Bean
    PaymentGateway momoGateway(HttpClient paymentHttpClient, MomoProperties props) {
        return new MomoGateway(paymentHttpClient, props.endpoint(), props.secretKey());
    }
}
```

Mọi thứ được nối ngay lúc khởi động, nên thiếu một bean là ứng dụng không lên, bạn biết trước khi có khách bấm thanh toán. Gặp "No qualifying bean" thì xem class đó nằm ở đâu: Spring chỉ quét package của class main và các package con. Thêm VNPay nghĩa là có hai `PaymentGateway`, Spring không tự chọn được và báo lỗi `required a single bean, but 2 were found`. Đặt `@Primary` lên bean mặc định, hoặc dùng `@Qualifier` để chọn bean theo tên.

## Singleton bean dùng chung cho mọi request

Mặc định mỗi bean chỉ có một object, gọi là singleton, và mọi request dùng chung nó. Server xử lý nhiều request cùng lúc, nên một field kiểu `private Order currentOrder` trong service sẽ bị khách này ghi đè lên khách kia. Khi bạn chạy một mình trên máy, mỗi lúc thường chỉ có một request nên lỗi này không lộ ra. Dữ liệu của từng request để ở tham số và biến trong method, field chỉ giữ cấu hình và những bean khác.

Muốn Spring tạo object mới mỗi lần lấy bean thì dùng `@Scope("prototype")`. Nhưng nếu bean đó được inject qua constructor của một singleton thì constructor chỉ chạy một lần, nên object cũng chỉ được tạo một lần. Bài tập 2 là một sự cố do lỗi này.

## Spring proxy và lời gọi trong cùng class

Với những bean có `@Transactional`, `@Async` hay `@Cacheable`, Spring tạo thêm một object bọc bên ngoài, gọi là proxy, rồi đưa proxy cho ai cần bean. Lời gọi từ ngoài đi qua proxy trước, nhờ đó transaction được mở. Khi một method gọi method khác trong cùng class, lời gọi không đi qua proxy, nên annotation trên method được gọi bị bỏ qua và Spring không báo lỗi gì. [Bài về @Transactional không chạy](https://steelreed.com/posts/phong-van-bi-hoi-transactional-khong-chay/) phân tích từ đầu đến cuối một trường hợp như vậy.

## Circular dependency giữa hai bean

A cần B trong constructor, B lại cần A. Spring không tạo bean nào trước được, và ứng dụng dừng lúc khởi động với `BeanCurrentlyInCreationException`. Nhiều câu trả lời trên mạng khuyên thêm `@Lazy`. Ứng dụng sẽ khởi động được, nhưng hai class vẫn phụ thuộc lẫn nhau. Thường là có một phần việc mà cả hai cùng cần. Tách phần đó thành bean thứ ba thì A và B không còn cần nhau nữa.

## Bài tập

### Bài 1: Duyệt PR chuyển sang @RequiredArgsConstructor của Lombok

`@RequiredArgsConstructor` của Lombok tự sinh constructor cho các field `final`. AI chuyển `OrderService` sang dùng nó, báo "ứng dụng lên bình thường, test xanh". Hôm sau, `POST /orders` trả 500 ngay request đầu tiên. Tìm lỗi, nghĩ ra test bắt được nó, rồi sửa.

```java
@Service
@RequiredArgsConstructor
public class OrderService {
    private final OrderRepository orderRepository;
    private PricingService pricingService;

    public Order place(PlaceOrderRequest req) {
        Money total = pricingService.total(req.items());
        return orderRepository.save(Order.of(req, total));
    }
}
```

::::deep[Lời giải Bài 1]
`pricingService` thiếu `final`, nên Lombok không đưa nó vào constructor và Spring không biết là cần. Ứng dụng vẫn lên, field là `null`, tới lần đầu gọi `place` thì có `NullPointerException`.

Test đơn giản nhất là `new OrderService(repo, pricing)`. Nó không biên dịch được, vì constructor sinh ra chỉ có một tham số. Thêm một test gọi `POST /orders` với ứng dụng thật. Test xanh của AI nhiều khả năng chưa bao giờ chạy qua `place`.

Sửa: `private final PricingService pricingService;`.
::::

### Bài 2: Hai job nhập CSV bị trộn dữ liệu của nhau

Hai job nhập CSV chạy cùng lúc, file A có 1.000 dòng, file B có 800 dòng. Kết quả nhập cho A có 1.000 dòng của A và 312 dòng của B lẫn vào. `CsvParser` có `@Scope("prototype")` và cất các dòng đã đọc trong field. `ImportService` là singleton, nhận `CsvParser` qua constructor. Vì sao lẫn, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
`ImportService` chỉ được tạo một lần, nên nó chỉ nhận một `CsvParser`, dù có ghi prototype. Hai job dùng chung parser đó và cùng thêm dòng vào một danh sách.

Trong 15 phút đầu, cho các job nhập chạy lần lượt, xoá phần đã lẫn rồi nhập lại cả hai file.

Sửa gốc: để `CsvParser` trả về danh sách dòng thay vì cất trong field, khi đó một object dùng chung cũng không sao. Nếu buộc phải giữ trong field thì nhận `ObjectProvider<CsvParser>` và gọi `getObject()` ở đầu mỗi lần nhập, lần nào cũng được một parser mới.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| inversion of control | /ɪnˈvɜːrʒən/ | đảo ngược quyền điều khiển | "With inversion of control, the framework creates objects and calls my code." |
| dependency injection | /dɪˈpɛndənsi ɪnˈdʒɛkʃən/ | tiêm phụ thuộc | "Dependency injection lets me swap implementations without touching the class." |
| coupling | /ˈkʌplɪŋ/ | độ phụ thuộc | "Depending on an interface keeps the coupling loose." |
| wire / wiring | /waɪər/ | nối các bean lại với nhau | "Spring wires the repository into the service through the constructor." |
| eager / lazy initialization | /ˈiːɡər/ /ˈleɪzi/ | khởi tạo sớm / lười | "Singletons are eagerly initialized, so misconfiguration fails fast at startup." |
| scope | /skoʊp/ | phạm vi | "Prototype scope gives you a new instance every time you ask." |
| lifecycle | /ˈlaɪfˌsaɪkəl/ | vòng đời | "The AOP proxy is created late in the bean lifecycle." |
| proxy | /ˈprɒksi/ | đối tượng đại diện | "@Transactional works through a proxy that wraps the bean." |
| self-invocation | /sɛlf ˌɪnvəˈkeɪʃən/ | tự gọi method nội bộ | "Self-invocation bypasses the proxy, so the annotation is ignored." |
| circular dependency | /ˈsɜːrkjələr/ | phụ thuộc vòng | "A circular dependency is usually a sign of misplaced responsibilities." |
| qualifier | /ˈkwɒlɪfaɪər/ | định danh bean | "When two beans share a type, I use a qualifier or a primary bean." |
| stateless | /ˈsteɪtləs/ | không giữ trạng thái | "Singleton beans must be stateless to be thread-safe." |
