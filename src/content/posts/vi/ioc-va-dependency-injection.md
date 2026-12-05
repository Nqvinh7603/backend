---
title: "IoC và Dependency Injection: Spring container hoạt động thế nào"
description: "Vì sao class tự new dependency thì không test riêng được; IoC, DI và ApplicationContext; tạo và inject bean, lifecycle, scope, proxy và self-invocation, circular dependency; cách duyệt code Spring do AI viết."
date: 2026-11-17
area: spring
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [dependency-injection, constructor-injection, bean-lifecycle, bean-scope, spring-proxy, circular-dependency]
---

:::summary
```mermaid
flowchart LR
  C["Class khai báo: cần PaymentGateway"] --> K["Container: ApplicationContext"]
  K --> B["Tạo bean, inject qua constructor"]
  B --> P["Bọc proxy: @Transactional, @Async"]
  C --> T["Unit test: new CheckoutService(fake)"]
```

- Class tự `new` dependency thì test không thay được bản giả, đổi implementation phải sửa chính class đó.
- **IoC**: framework tạo và nối object. **DI**: dependency được đưa vào qua constructor thay vì class tự tạo.
- Constructor injection là mặc định: field `final`, test bằng `new`, thiếu bean hay vòng phụ thuộc báo ngay lúc startup.
- Singleton dùng chung mọi thread nên phải stateless; prototype inject vào singleton chỉ được lấy một lần.
- `@Transactional`, `@Async`, `@Cacheable` chạy qua **proxy**; gọi `this.method()` thì annotation bị bỏ qua.

**Đọc tiếp nếu:** một class của bạn chỉ test được khi bật cả Spring context, hoặc `@Transactional` "không chạy" mà không báo lỗi.
:::

::::sheet
### IoC và DI
**IoC** là nguyên lý: framework nắm quyền tạo và nối object ("Don't call us, we'll call you"). **DI** là cách làm: dependency được đưa vào object thay vì object tự `new`.

```java
// Tight coupling: tự new class cụ thể
class ReportService { Repo repo = new MySqlRepo(); }

// DI: nhận interface từ bên ngoài
class ReportService {
    private final Repo repo;
    ReportService(Repo repo) { this.repo = repo; }
}
```

### Bean và container
**Bean** là object do container (`ApplicationContext`) tạo và quản lý. Singleton được tạo sẵn lúc startup, nên lỗi cấu hình lộ ra ngay (fail fast).

- Class của mình: `@Service`, `@Repository`, `@Controller`
- Class thư viện: method `@Bean` trong `@Configuration`
- `@Repository` dịch exception JDBC/JPA sang Spring
- Scan chỉ quét package của class main và con

### Constructor injection là mặc định
Có ba cách inject; **constructor** thắng vì field `final`, test bằng `new`, vòng phụ thuộc báo ngay lúc startup.

| Cách | Field `final` | Test không cần Spring |
| --- | --- | --- |
| Field | Không | Khó, phải reflection |
| Constructor | Có | Dễ |
| Setter | Không | Được, cho dependency tuỳ chọn |

### Scope và thread safety
Mặc định **singleton**: một instance mỗi container, dùng chung cho mọi thread, nên phải **stateless**. Prototype tạo mới mỗi lần lấy.

- Giữ state theo request trong field: race condition
- Prototype inject vào singleton: chỉ lấy một lần
- Cần mới mỗi lần: `ObjectProvider`
- DTO, entity không phải bean

### Proxy và self-invocation
`@Transactional`, `@Async`, `@Cacheable` chạy qua **proxy** bọc ngoài bean. Gọi `this.method()` trong cùng class không qua proxy, annotation **bị bỏ qua**.

```mermaid
flowchart TD
  C["Controller"] --> P["Proxy: mở transaction"]
  P --> T["Bean thật: placeOrder()"]
  T -->|"this.audit()"| A["audit(): không qua proxy, không transaction"]
```

### Ghi nhớ
- IoC là nguyên lý, DI là một cách làm.
- Constructor injection mặc định, field `final`.
- Singleton bean phải stateless.
- Circular dependency: thiết kế lại, đừng bật lại cho phép.
### Điểm phỏng vấn
- IoC khác DI? → IoC là nguyên lý, DI là cách làm.
- Vì sao `@Transactional` không chạy? → Self-invocation gọi thẳng object, không qua proxy.
- Hai bean cùng interface? → `@Primary` cho mặc định, `@Qualifier` chỉ đích danh.
### Lỗi thường gặp
- Dùng `@RequiredArgsConstructor` nhưng field không `final`, giữ `null`.
- Đặt annotation trên method private hoặc final với CGLIB proxy.
- Vừa `@Service` vừa `@Bean` cho một class, sinh hai bean.
::::

::::lab
**Nhiệm vụ:** Thêm phí chuyển tiền cho MiniWallet (Phase 1, `wallet-service`): có hai bean `FeePolicy` để Spring báo lỗi lúc khởi động, rồi chọn bean bằng cấu hình.

**Tự viết:** `FeePolicy`, `FlatFeePolicy`, `PercentFeePolicy`, `FeeQuoteService`, unit test · **Được nhờ agent:** endpoint `GET /transfers/fee`, khung test tích hợp.

1. Tạo interface `FeePolicy` (`name()`, `feeFor(amount)`) ở `domain/` và hai `@Component` ở `application/`: phí cố định 2.00 và phí 1%.
2. Viết `FeePolicy` vào constructor của `FeeQuoteService`, trả phí và tổng tiền trừ; chạy `make test`: context không lên.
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

## 1. Vấn đề

Test cho `CheckoutService.checkout` phải bật cả Spring context, chạy **40 giây**, và mỗi lần chạy trừ 10.000 đ thật trên sandbox Momo. Lý do: class tự `new MomoGateway()` bên trong, test không có chỗ đưa cổng giả vào. Thêm VNPay lại phải sửa chính class đó.

## 2. Ý chính

Class tự tạo dependency thì giữ luôn quyền chọn implementation. Gỡ bằng cách đảo quyền đó ra ngoài: class chỉ khai báo cần gì (qua constructor, theo interface), chỗ khác lắp ráp. Chỗ lắp ráp có thể là hàm `main` (Go hay làm vậy) hoặc một **container** (Spring, ASP.NET Core, NestJS).

Cái giá của container: lỗi lắp ráp chuyển từ lúc compile sang lúc startup, và có proxy chạy ngầm.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Constructor injection | mặc định cho dependency bắt buộc | constructor dài: đó là tín hiệu tách class |
| `ObjectProvider<T>` | dependency tuỳ chọn, lấy lazy, lấy mới mỗi lần | dependency bắt buộc |
| Field `@Autowired` | code test, demo | code production: không `new` được để test |
| `@Bean` trong `@Configuration` | class thư viện, cần nhiều bước tạo | class đã gắn `@Service`: sinh hai bean |
| `@Lazy` cho vòng phụ thuộc | chữa cháy tạm khi nâng cấp | thay cho thiết kế lại |

### 2.1 Scope và proxy gây lỗi gì?

- **Singleton** (mặc định) là một instance mỗi container, dùng chung mọi thread: field giữ state theo request là race condition.
- **Prototype** inject vào singleton chỉ được tạo **một lần** lúc inject; cần mới mỗi lần thì `ObjectProvider.getObject()`.
- Proxy được tạo ở **cuối** lifecycle của bean (sau `@PostConstruct`), và chỉ chặn lời gọi từ ngoài vào. `this.save()` trong cùng class bỏ qua proxy, nên `@Transactional` mất tác dụng.

## 3. Trong Java

Constructor nhận interface; unit test gọi `new` với bản giả, không cần Spring.

```java
interface PaymentGateway { PaymentResult pay(Order order); }

@Service
class CheckoutService {
    private final PaymentGateway gateway;
    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; }  // một constructor: không cần @Autowired
    PaymentResult checkout(Order order) { return gateway.pay(order); }
}

@Configuration
class PaymentConfig {
    @Bean
    PaymentGateway momoGateway(HttpClient paymentHttpClient, MomoProperties props) {
        return new MomoGateway(paymentHttpClient, props.endpoint(), props.secretKey());
    }
}

// Unit test: không Spring, không mạng
var checkout = new CheckoutService(order -> PaymentResult.ok());
assertTrue(checkout.checkout(order).isSuccess());   // < 1 ms thay vì 40 s
```

Ngôn ngữ khác: Go lắp tay trong `main` hoặc sinh code lắp ráp bằng Wire; C# có container sẵn trong ASP.NET Core (`builder.Services.AddScoped<...>()`).

::::deep[Component scan, bean lifecycle và circular dependency]
- `@SpringBootApplication` gồm `@ComponentScan`, chỉ quét package của class main và package con: đặt class main ở package gốc, không thì gặp "No qualifying bean".
- `ApplicationContext` tạo sẵn mọi singleton lúc startup, nên thiếu bean hay vòng phụ thuộc lộ ra ngay (**fail fast**).
- Lifecycle: đọc định nghĩa → gọi constructor → inject → `@PostConstruct` → **bọc proxy** → sẵn sàng → `@PreDestroy` khi context đóng. Gọi method `@Transactional` trong `@PostConstruct` là chạy trên object thật, chưa có proxy.
- A cần B, B cần A qua constructor: `BeanCurrentlyInCreationException` lúc startup. Từ Spring Boot 2.6 vòng phụ thuộc bị cấm mặc định. Gần như luôn là chia trách nhiệm sai: tách phần dùng chung ra bean thứ ba, hoặc đảo một chiều bằng event.
- Chỉ thứ stateless và dùng chung mới là bean; DTO và entity là dữ liệu tạo theo request.
::::

## 4. Làm việc với AI

**Giao cho AI:** chuyển field injection sang constructor, sinh unit test bằng `new` với bản giả, đọc log startup tìm vòng phụ thuộc.

**Tự kiểm trong code AI viết:**

- [ ] Không còn `@Autowired` trên field trong production; dependency là `private final`.
- [ ] Có `@RequiredArgsConstructor` thì mọi field cần inject đều `final`.
- [ ] Bean singleton không có field giữ state theo request.
- [ ] Không gọi `this.x()` tới method có `@Transactional`, `@Async`, `@Cacheable`.
- [ ] Unit test của service dùng `new`; `@SpringBootTest` chỉ cho test tích hợp.

## 5. Bài tập

### Bài 1: Duyệt refactor "chỉ đổi sang Lombok"

AI chuyển `OrderService` sang `@RequiredArgsConstructor`, báo "context lên bình thường, test xanh". Một ngày sau, `POST /orders` trả 500 ở request đầu tiên. Tìm lỗi, nêu test bắt được, sửa.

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
`pricingService` thiếu `final`, nên Lombok không đưa nó vào constructor và Spring không inject. Context vẫn lên vì không ai đòi bean đó; `NullPointerException` nổ ở lần đầu gọi `place`.

Test: unit test `new OrderService(repo, pricing)` không biên dịch, vì constructor sinh ra chỉ có một tham số; thêm một test gọi `POST /orders` qua context. Test "xanh" của AI có lẽ mock cả `OrderService` hoặc không đi qua `place`.

Sửa: `private final PricingService pricingService;`.
::::

### Bài 2: Đọc sự cố trộn dữ liệu

Hai job import CSV chạy cùng lúc: file A 1.000 dòng, file B 800 dòng; kết quả là 1.000 dòng của A cộng 312 dòng của B lẫn vào. `CsvParser` có `@Scope("prototype")` và giữ danh sách dòng trong field; `ImportService` (singleton) nhận `CsvParser` qua constructor. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** prototype inject vào singleton chỉ được lấy **một lần**, nên hai job dùng chung một `CsvParser` và chung danh sách dòng: race condition.
- **15 phút:** cho job import chạy tuần tự, rồi chạy lại file B.
- **Sửa gốc:** inject `ObjectProvider<CsvParser>` và gọi `getObject()` mỗi lần import, hoặc làm `CsvParser` stateless: trả về danh sách dòng thay vì giữ trong field.
::::

## Tóm tắt

- IoC là nguyên lý, DI là kỹ thuật: class khai báo cần gì, chỗ khác lắp ráp.
- Constructor injection mặc định; quên `final` với `@RequiredArgsConstructor` thì field giữ `null`.
- Singleton phải stateless; cần prototype mới mỗi lần thì dùng `ObjectProvider`.
- Proxy chỉ chặn lời gọi từ ngoài; `this.method()` mất `@Transactional`.
- Vòng phụ thuộc là chia trách nhiệm sai: tách bean hoặc dùng event, đừng `@Lazy`.

Đọc thêm: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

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
