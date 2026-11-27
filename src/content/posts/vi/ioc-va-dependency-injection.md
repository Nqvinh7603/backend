---
title: "IoC và Dependency Injection: Spring container hoạt động thế nào"
description: "Vì sao class tự new dependency thì không test riêng được; IoC, DI và ApplicationContext; tạo và inject bean, vòng đời, scope, proxy và self-invocation, circular dependency; cách duyệt code Spring do AI viết."
date: 2026-11-17
area: spring
level: mid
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
- IoC: framework tạo và nối object. DI: dependency được đưa vào qua constructor thay vì class tự tạo.
- Constructor injection là mặc định: field `final`, test bằng `new`, thiếu bean hay vòng phụ thuộc báo ngay lúc startup.
- Singleton dùng chung mọi thread nên phải stateless; prototype inject vào singleton chỉ được lấy một lần.
- `@Transactional`, `@Async`, `@Cacheable` chạy qua proxy; gọi `this.method()` thì annotation bị bỏ qua.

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

## 1. Vấn đề thật

Test cho `CheckoutService.checkout` phải bật cả Spring context, chạy 40 giây, và mỗi lần chạy trừ 10.000 đ thật trên sandbox Momo. Lý do: class tự `new MomoGateway()` bên trong, test không có chỗ nào để đưa cổng giả vào. Thêm VNPay lại phải sửa chính class đó.

## 2. Vì sao khó test

**Ý chính:** class tự tạo dependency thì giữ luôn quyền chọn implementation; muốn thay (cho test, cho nhà cung cấp mới) phải mở class ra sửa. Gỡ bằng cách đảo quyền đó ra ngoài: class chỉ khai báo cần gì, chỗ khác lắp ráp.

Hình dung container là nhà máy giao xe tận nhà: bạn chỉ nói "tôi cần xe máy", **nhà máy** (IoC container) sản xuất, lắp ráp rồi **giao tận nhà**. Giao tận nhà là **dependency injection**, chiếc xe là **dependency**.

```mermaid
flowchart LR
  subgraph T[Truyền thống]
    direction LR
    A1[Code của mình] -- tự mua và lắp từng phụ tùng --> P1[Engine, Frame, Wheel]
    P1 --> O1[Object cần dùng]
  end
  subgraph I[IoC]
    direction LR
    A2[Code của mình] -- khai báo: cần xe máy --> F[IoC container]
    F -- inject dependency đã lắp sẵn --> A2
  end
```

| Câu hỏi | Câu trả lời, ngôn ngữ nào cũng vậy |
| --- | --- |
| Vì sao không test riêng được | Dependency bị tạo bên trong; test không có chỗ đưa bản giả vào |
| Gỡ thế nào | Nhận dependency qua constructor và phụ thuộc interface (Dependency Inversion) |
| Ai lắp ráp | Hàm `main` tự lắp (Go hay làm vậy), hoặc một container (Spring, ASP.NET Core, NestJS) |
| Container tốn gì | Lỗi lắp ráp chuyển từ lúc compile sang lúc startup; có thêm proxy chạy ngầm |

## 3. Mô hình tư duy

**Ý chính:** class chỉ nói "cần gì". Container trả lời bốn câu còn lại: ai được inject, bao nhiêu instance, sống bao lâu, có bị bọc proxy không; bạn phải biết nó trả lời thế nào.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Constructor injection | Mặc định cho dependency bắt buộc | Constructor dài: đó là tín hiệu tách class, không phải lý do đổi sang field |
| Setter, `ObjectProvider<T>` | Dependency tuỳ chọn, cần lấy lười hoặc lấy mới mỗi lần | Dependency bắt buộc |
| Field `@Autowired` | Code test, demo | Code production: không `new` được để test |
| `@Service`, `@Repository`… | Class của mình | Class thư viện không sửa được |
| `@Bean` trong `@Configuration` | Class thư viện, cần nhiều bước tạo | Class đã gắn `@Service`: sinh hai bean |
| `@Primary`, `@Qualifier`, `Map<String, T>` | Nhiều bean cùng kiểu | Chỉ có một implementation |
| `@Lazy`, `allow-circular-references` | Chữa cháy tạm thời khi nâng cấp | Thay cho thiết kế lại |

## 4. Trong Java

**Ý chính:** constructor nhận interface; Spring gọi constructor duy nhất đó và truyền bean vào; unit test gọi `new` với bản giả, không cần Spring.

```java
interface PaymentGateway { PaymentResult pay(Order order); }

@Service
class CheckoutService {
    private final PaymentGateway gateway;
    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; } // một constructor: không cần @Autowired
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
assertTrue(checkout.checkout(order).isSuccess());
```

Ngôn ngữ khác: Go không có container mặc định, lắp tay trong `main` hoặc sinh code lắp ráp lúc build bằng Wire. C# có container sẵn trong ASP.NET Core (`builder.Services.AddScoped<...>()`); Node.js có NestJS (`@Injectable()`), hoặc truyền dependency qua tham số hàm.

::::deep[Coupling: từ tự `new` tới lắp ráp bằng tay]
Phụ thuộc interface và nhận dependency từ ngoài thì dễ thay, dễ test; tự `new` class cụ thể thì không. **Tight coupling** (liên kết chặt): A biết class cụ thể của B và tự tạo B. **Loose coupling** (liên kết lỏng): A chỉ biết interface của B.

**Tight coupling**

```java
class MomoGateway {
    PaymentResult pay(Order order) { /* gọi API Momo */ }
}

class CheckoutService {
    private final MomoGateway gateway = new MomoGateway();   // tự tạo, gắn chết vào Momo

    PaymentResult checkout(Order order) {
        return gateway.pay(order);
    }
}
```

Thêm VNPay phải sửa `CheckoutService`; test `checkout` mà không gọi Momo thật gần như không thể.

**Loose coupling qua interface + constructor**

```java
interface PaymentGateway {
    PaymentResult pay(Order order);
}

class MomoGateway implements PaymentGateway { ... }
class VnPayGateway implements PaymentGateway { ... }

class CheckoutService {
    private final PaymentGateway gateway;

    CheckoutService(PaymentGateway gateway) {   // nhận từ bên ngoài
        this.gateway = gateway;
    }
}
```

Đây là **Dependency Inversion Principle** (chữ D trong SOLID), chạy được nhờ đa hình.

**Nhưng ai sẽ lắp ráp?**

```java
PaymentGateway momo = new MomoGateway(httpClient, momoConfig);
PaymentGateway vnpay = new VnPayGateway(httpClient, vnpayConfig);
CheckoutService checkout = new CheckoutService(momo);
RefundService refund = new RefundService(vnpay, orderRepository);   // lỡ tay truyền nhầm?
```

Lắp tay hàng trăm class: tự lo thứ tự tạo, vòng đời, dễ truyền nhầm, kẹt khi phụ thuộc vòng.

- DIP: module cấp cao và cấp thấp cùng phụ thuộc vào abstraction.
- Vòng đời: khi nào đóng connection pool?
- Phụ thuộc vòng: A cần B, B cần A, tạo cái nào trước?
::::

::::deep[Inversion of Control và các dạng IoC khác]
Framework tạo object, nối chúng và gọi code của bạn khi cần ("Don't call us, we'll call you").

- Truyền thống: tự mua máy, khung, bánh rồi tự lắp, phải biết mọi chi tiết và thứ tự lắp.
- Ngoài DI, IoC còn có **template method** (framework gọi hook method của bạn), **callback/event listener**, **service locator** (bạn hỏi một registry để lấy dependency). Spring dùng DI, dạng phổ biến nhất.
::::

::::deep[ApplicationContext, BeanFactory và component scan]
Container (`ApplicationContext`) tạo và quản lý bean; bean A cần B thì container tìm hoặc tạo B rồi inject vào A. `ApplicationContext` mở rộng `BeanFactory` và tạo sẵn mọi singleton lúc startup: thiếu bean hay vòng phụ thuộc lộ ra ngay (**fail fast**).

:::pitfall[@ComponentScan chỉ quét package của class main và package con]{level=junior}
`@SpringBootApplication` gồm `@ComponentScan`, nên đặt class main ở package gốc (`com.example.shop`), không thì gặp "No qualifying bean".
:::

- **Bean** thường là controller, service, repository, config, client. B có rồi thì container lấy ra dùng lại.
- `ApplicationContext` thuộc **Spring Framework**, không riêng Spring Boot. Boot chỉ tự cấu hình (auto-configuration) và tạo context cho bạn.
- Lỗi lộ ra lúc khởi động, không đợi request đầu tiên. Scan không quét toàn bộ classpath; class ngoài cây package của class main không thành bean.

| | `BeanFactory` | `ApplicationContext` |
| --- | --- | --- |
| Vai trò | Interface gốc, chỉ tạo/lấy bean | Mở rộng `BeanFactory` |
| Khởi tạo singleton | Lazy (khi được hỏi) | **Eager** lúc startup (mặc định) |
| Tính năng thêm | | Event, i18n (`MessageSource`), `Environment`/profile, đăng ký `BeanPostProcessor` tự động, resource loading |
| Dùng khi | Gần như không dùng trực tiếp | Mọi app Spring |
::::

::::deep[Tạo bean: stereotype, `@Bean`, full mode và lite mode]
Class của mình gắn stereotype (`@Service`...); class thư viện hoặc cần nhiều bước tạo thì dùng method `@Bean` trong `@Configuration`.

**Cách 1: stereotype annotation**

```java
@Service
public class CheckoutService { ... }
```

| Annotation | Dùng cho | Khác biệt thật |
| --- | --- | --- |
| `@Component` | Bean chung chung | Gốc của các stereotype |
| `@Service` | Tầng nghiệp vụ | Chỉ là tên gọi |
| `@Repository` | Truy cập dữ liệu | **Dịch exception** JDBC/JPA thành `DataAccessException` |
| `@Controller` / `@RestController` | Tầng web | `DispatcherServlet` map request |
| `@Configuration` | Định nghĩa bean | Được CGLIB proxy |

**Cách 2: `@Configuration` + `@Bean`**

```java
@Configuration
public class PaymentConfig {

    @Bean
    public HttpClient paymentHttpClient() {
        return HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .build();
    }

    @Bean
    public PaymentGateway momoGateway(HttpClient paymentHttpClient, MomoProperties props) {
        return new MomoGateway(paymentHttpClient, props.endpoint(), props.secretKey());
    }
}
```

Tham số của method `@Bean` cũng được inject; tên bean mặc định là tên method. Cần đăng ký nhiều bean theo logic (vòng lặp, điều kiện), Spring Framework 7 có thêm `BeanRegistrar` để đăng ký bean bằng code.

:::tradeoff[@Configuration full mode hay lite mode (proxyBeanMethods)]{level=senior}
Full mode (`proxyBeanMethods = true`, mặc định) bọc class bằng **CGLIB subclass**, nên `@Bean` gọi `@Bean` khác vẫn nhận **cùng một singleton**. Lite mode thì mỗi lần gọi tạo object mới.
:::

- CGLIB subclass là class con sinh lúc runtime. Ví dụ lời gọi: `new MomoGateway(paymentHttpClient(), ...)`.
- Lite mode: `@Configuration(proxyBeanMethods = false)`; khi đó nhận dependency qua tham số method thay vì gọi method.
- `@Bean` trong `@Component` thường cũng là lite mode: lời gọi là gọi method Java bình thường.
- Spring Boot dùng lite mode cho auto-config để khởi động nhanh hơn.
::::

::::deep[Inject bean: field, constructor, setter và nhiều bean cùng kiểu]
Constructor injection là mặc định; setter cho dependency tuỳ chọn; tránh field injection trong production.

**Field injection**

```java
@Service
public class ReportService {
    @Autowired
    private OrderRepository orderRepository;
}
```

**Constructor injection**

```java
@Service
public class ReportService {
    private final OrderRepository orderRepository;

    public ReportService(OrderRepository orderRepository) {   // không cần @Autowired
        this.orderRepository = orderRepository;
    }
}
```

:::til[Class chỉ có một constructor thì không cần @Autowired]{level=junior}
Từ Spring 4.3; Lombok `@RequiredArgsConstructor` cộng field `final` sinh sẵn constructor đó.
:::

:::pitfall[`@RequiredArgsConstructor` chỉ inject field `final`, field thường giữ `null`]{level=mid}
Quên `final` thì Spring không inject, context vẫn lên, và `NullPointerException` chỉ nổ ở request đầu tiên dùng field đó. Luôn khai báo `private final`.
:::

**Setter injection**

```java
@Service
public class ReportService {
    private ReportExporter exporter;

    @Autowired
    public void setExporter(ReportExporter exporter) {
        this.exporter = exporter;
    }
}
```

:::tradeoff[Field, constructor hay setter injection]{level=mid}
| | Field | Constructor | Setter |
| --- | --- | --- | --- |
| Field `final`, immutable | Không | **Có** | Không |
| Test không cần Spring | Khó (reflection) | **Dễ**: `new ReportService(mockRepo)` | Được |
| Phát hiện vòng phụ thuộc | Muộn | Ngay lúc startup | Muộn |
| Dùng khi | Code test, demo | **Mặc định** | Dependency tuỳ chọn |
:::

:::tradeoff[Nhiều bean cùng kiểu: @Primary, @Qualifier hay inject cả collection]{level=mid}
`MomoGateway` và `VnPayGateway` cùng là `PaymentGateway`, inject `PaymentGateway` sẽ lỗi `NoUniqueBeanDefinitionException`.

```java
@Bean @Primary                          // 1. bean mặc định khi không chỉ rõ
PaymentGateway momoGateway(...) { ... }

public RefundService(@Qualifier("vnPayGateway") PaymentGateway gateway) { ... }  // 2. chỉ đích danh

public PaymentRouter(Map<String, PaymentGateway> gateways) { ... }  // 3. lấy tất cả: key = tên bean
public PaymentRouter(List<PaymentGateway> gateways) { ... }         //    hoặc List, sắp theo @Order
```

Cách 3 hợp **strategy pattern**: thêm cổng thanh toán chỉ cần thêm bean.
:::

- Dependency không bắt buộc: `Optional<T>`, `@Autowired(required = false)`, hoặc `ObjectProvider<T>` (lấy lười, có `getIfAvailable()`).
- Strategy pattern với cách 3: không phải sửa router.
- Lombok chỉ đưa field `final` (và field `@NonNull` chưa gán) vào constructor; ví dụ quên `final`: `private PricingService pricingService;`. Nên có ít nhất một test khởi động context gọi qua các endpoint chính.
- Constructor injection đảm bảo dependency bắt buộc: thiếu thì không tạo được object; field injection có thể null nếu tạo ngoài Spring.
- Constructor dài là tín hiệu class làm quá nhiều việc; field và setter che giấu điều này.
- Setter cũng dùng cho dependency cần đổi sau khi tạo. Field/setter phát hiện vòng phụ thuộc muộn hoặc che giấu.
- Bài [Adapter và Factory](/posts/adapter-va-factory-pattern) dùng cách 3 để dựng registry `Map<ListingType, BookingHandler>` có kiểm tra trùng/thiếu lúc khởi động. Bài đó dựng registry từ `List<BookingHandler>`, so với simple factory bằng `switch`, chạy thử bẫy `@RequiredArgsConstructor` và bẫy inject theo class cha khi các lớp con cũng là bean. Nó cũng kể hai hình ảnh (ông chủ và nhân viên làm pizza, nhà máy lắp xe đạp) để phân biệt Dependency Inversion, IoC và DI.
::::

::::deep[Vòng đời của bean]
Constructor, inject, `@PostConstruct`, **rồi mới** bọc AOP proxy; context đóng thì gọi `@PreDestroy`.

```mermaid
flowchart TD
  A[Đọc BeanDefinition<br/>scan / @Bean] --> B[BeanFactoryPostProcessor<br/>sửa definition, ví dụ resolve placeholder]
  B --> C[Khởi tạo: gọi constructor]
  C --> D[Populate: inject field/setter]
  D --> E[Aware callbacks<br/>BeanNameAware, ApplicationContextAware]
  E --> F[BeanPostProcessor.before<br/>@PostConstruct chạy ở đây]
  F --> G[InitializingBean.afterPropertiesSet<br/>rồi init-method]
  G --> H[BeanPostProcessor.after<br/>AOP proxy được tạo ở đây]
  H --> I[Bean sẵn sàng sử dụng]
  I --> J[Context đóng: @PreDestroy<br/>DisposableBean.destroy, destroy-method]
```

| Thành phần | Can thiệp vào |
| --- | --- |
| **`BeanFactoryPostProcessor`** | *Định nghĩa* bean, trước khi tạo |
| **`BeanPostProcessor`** | *Instance* sau khi tạo: `@Autowired`, `@Async`, `@Transactional`, `@Scheduled` chạy bằng nó |

Spring Framework 7 bỏ hỗ trợ `@PostConstruct`, `@Resource`, `@Inject` trong package `javax.*`; chỉ bản `jakarta.annotation`/`jakarta.inject` còn tác dụng.

:::pitfall[Dependency inject qua field/setter chưa có trong constructor]{level=mid}
Logic khởi tạo cần dependency đặt ở `@PostConstruct`, hoặc dùng constructor injection. **Prototype bean không có destroy callback.**
:::

:::pitfall[Gọi @Transactional từ @PostConstruct của chính bean không có transaction]{level=senior}
Proxy tạo ở **bước cuối** (`postProcessAfterInitialization`), nên trong `@PostConstruct` bạn đang gọi object gốc. Việc khởi động cần transaction đặt trong listener `ApplicationReadyEvent`.
:::
::::

::::deep[Bean scope: singleton, prototype, request]
Scope quyết định số instance; mặc định là singleton dùng chung cho mọi thread.

| Scope | Số instance | Ghi chú |
| --- | --- | --- |
| `singleton` (mặc định) | Một mỗi bean definition **trong một container** | Không phải singleton toàn JVM |
| `prototype` | Mỗi lần lấy/inject tạo mới | Không có destroy callback |
| `request`, `session` | Một mỗi HTTP request / session | Chỉ web app |

:::pitfall[Singleton bean giữ state theo request trong field gây race condition]{level=mid}
Mọi request dùng chung một instance:

```java
@Service
public class PriceService {
    private Order currentOrder;          // BUG: hai request đè lên nhau

    public Money price(Order order) {
        this.currentOrder = order;        // race condition
        ...
    }
}
```

Giữ bean **stateless**; state theo request đi qua tham số method.
:::

:::pitfall[Prototype inject vào singleton chỉ được lấy một lần]{level=mid}
Singleton tạo một lần nên prototype inject qua constructor cũng chỉ lấy **một lần**. Cách đúng:

```java
@Service
public class ImportService {
    private final ObjectProvider<CsvParser> parserProvider;   // CsvParser là @Scope("prototype")

    public ImportService(ObjectProvider<CsvParser> parserProvider) {
        this.parserProvider = parserProvider;
    }

    public void importFile(Path file) {
        CsvParser parser = parserProvider.getObject();         // mỗi lần gọi là một instance mới
        parser.parse(file);
    }
}
```
:::

- Scope `application`: một mỗi `ServletContext`; `websocket`: một mỗi WebSocket session.
- Field của singleton chỉ nên là dependency `final` hoặc cấu hình bất biến. DTO, entity không phải bean.
- Prototype lấy một lần thì mất ý nghĩa "mỗi lần một cái mới".

Lựa chọn khác: method `@Lookup`, hoặc `@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)`. Bean `request`/`session` inject vào singleton thì Spring bắt buộc dùng **scoped proxy**: mỗi lần gọi method, proxy tìm instance đúng của request hiện tại.
::::

::::deep[Proxy: self-invocation, JDK dynamic proxy và CGLIB]
`@Transactional`, `@Async`, `@Cacheable`, `@Validated`, `@PreAuthorize` chạy nhờ **proxy** bọc ngoài bean; không qua proxy thì annotation vô tác dụng.

```mermaid
sequenceDiagram
  participant C as OrderController
  participant P as Proxy của OrderService
  participant T as OrderService (object thật)
  C->>P: placeOrder()
  P->>P: mở transaction
  P->>T: placeOrder()
  T->>T: this.sendEmail() gọi nội bộ, KHÔNG qua proxy
  T-->>P: return
  P->>P: commit / rollback
  P-->>C: return
```

:::pitfall[@Transactional và @Async bị bỏ qua khi self-invocation]{level=mid}
`this.otherMethod()` không qua proxy, nên `@Transactional`/`@Async` trên `otherMethod` **bị bỏ qua**. Sửa: tách sang bean khác (sạch nhất), hoặc inject chính mình qua `@Lazy`/`ObjectProvider` (không đẹp).
:::

:::pitfall[Annotation trên method private hoặc final không có tác dụng với CGLIB proxy]{level=mid}
Subclass CGLIB không override được method **`private`** hoặc **`final`**, nên `@Transactional`, `@Async`, `@Cacheable`... trên đó vô tác dụng.
:::

Proxy giống thư ký trước phòng giám đốc: khách gọi qua thư ký thì được ghi sổ, giám đốc tự gọi chính mình thì không. Proxy chặn lời gọi, làm việc thêm (mở transaction, đẩy sang thread khác...). Với `@Async`, self-invocation không báo gì mà method lặng lẽ chạy đồng bộ trên thread của caller; xem [bài CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo).

| | JDK dynamic proxy | CGLIB proxy |
| --- | --- | --- |
| Cơ chế | Implement cùng interface | Tạo subclass lúc runtime |
| Yêu cầu | Bean phải có interface | Class không `final`, method không `final`/`private` |
| Mặc định | Spring Framework thuần khi có interface | **Spring Boot** (`spring.aop.proxy-target-class=true`) |

Từ Spring Framework 7, mặc định CGLIB toàn cục (như Spring Boot đặt) áp dụng nhất quán cho mọi loại proxy, kể cả `@Async`; một bean muốn ngoại lệ thì gắn `@Proxyable(INTERFACES)`.

Kiểu runtime của bean là `OrderService$$SpringCGLIB$$0`, không phải `OrderService`, nên so sánh `getClass()` sẽ sai.
::::

::::deep[Circular dependency và ba tầng cache singleton]
A cần B, B cần A qua constructor thì Spring báo `BeanCurrentlyInCreationException` ngay lúc startup; vòng phụ thuộc gần như luôn là chia trách nhiệm sai.

```java
@Service
class OrderService {
    OrderService(InventoryService inventory) { ... }
}

@Service
class InventoryService {
    InventoryService(OrderService orders) { ... }
}
```

Từ **Spring Boot 2.6** bị **cấm mặc định** (`spring.main.allow-circular-references=false`), kể cả field injection.

| Ưu tiên | Cách xử lý |
| --- | --- |
| 1 | **Thiết kế lại**: tách phần dùng chung ra bean thứ ba, hoặc gộp hai class |
| 2 | **Event** (`ApplicationEventPublisher`) đảo một chiều phụ thuộc |
| 3 | `@Lazy` ở một tham số constructor: chữa cháy, che vấn đề thiết kế |
| 4 | Bật lại `allow-circular-references=true`: tạm thời khi nâng cấp |

Với **field/setter injection**, Spring từng giải được vòng nhờ **ba tầng cache** cho singleton:

1. `singletonObjects`: bean đã hoàn chỉnh.
2. `earlySingletonObjects`: bean đã tạo object nhưng chưa inject xong (early reference).
3. `singletonFactories`: factory tạo early reference (có thể là proxy nếu bean cần AOP).

Spring tạo `OrderService` bằng constructor rỗng, đưa early reference vào cache. Khi tạo `InventoryService` cần `OrderService`, nó lấy bản "chưa xong" đó ra inject. Chạy được, nhưng bean có thể bị dùng khi chưa khởi tạo xong.

Prototype bean: container tạo xong là giao cho bạn, không quản lý tiếp. `@Lazy` khiến Spring inject proxy lười, chỉ resolve khi dùng lần đầu. Gộp hai class khi thực ra chúng là một.
::::

::::deep[Các tầng trong project Spring Boot và Dependency Inversion]
Chỉ thứ **stateless và dùng chung** mới là bean; DTO và entity là dữ liệu tạo theo request.

| Tầng | Trách nhiệm | Bean? |
| --- | --- | --- |
| Controller | Nhận request, gọi service | `@RestController` |
| Service | Nghiệp vụ, transaction | `@Service` |
| Repository | Truy vấn dữ liệu | `@Repository` / interface Spring Data |
| DTO, Entity | Chở dữ liệu / ánh xạ bảng | Không (Entity do JPA quản lý) |

Kiểm hướng phụ thuộc giữa các tầng bằng **ArchUnit**, đừng trông vào review bằng mắt.

**Dependency Injection** là kỹ thuật (ai đưa dependency vào); **Dependency Inversion** là nguyên lý (cùng phụ thuộc abstraction thuộc phía nghiệp vụ). Service nhận `JpaOrderRepository` cụ thể vẫn vi phạm DIP; sửa bằng interface `OrderRepository` cạnh domain, adapter JPA cài đặt nó.

- Controller map endpoint; DTO chở dữ liệu giữa các tầng, che field nhạy cảm của entity, là object thường; Repository thao tác dữ liệu.
- Ví dụ hướng phụ thuộc: controller không gọi thẳng repository, domain không phụ thuộc web.
- DI ở đây là Spring, qua constructor. DIP là chữ D trong SOLID: nghiệp vụ không phụ thuộc hạ tầng.
- Vi phạm DIP còn có: import entity JPA và `JpaRepository` trong nghiệp vụ.
- Cách tổ chức codebase quanh nguyên lý này: [Kiến trúc codebase: layered, hexagonal, onion, clean](/posts/kien-truc-layered-hexagonal-clean).
::::

::::deep[Ví dụ: controller mỏng, service giữ nghiệp vụ và validate]
Tách logic nghiệp vụ đang nằm ở controller sang tầng service:

```java
// Trước: controller làm mọi thứ
@RestController
@RequestMapping("/api/products")
class ProductController {
    @Autowired ProductRepository repo;

    @PostMapping
    Product create(@RequestBody ProductRequest req) {
        if (repo.existsBySku(req.sku())) throw new IllegalStateException("sku exists");
        Product p = new Product(req.sku(), req.name(), req.price());
        return repo.save(p);
    }
}

// Sau: controller chỉ là lớp vận chuyển HTTP
@RestController
@RequestMapping("/api/products")
class ProductController {
    private final ProductService productService;

    ProductController(ProductService productService) {
        this.productService = productService;
    }

    @PostMapping
    ResponseEntity<ProductResponse> create(@Valid @RequestBody ProductRequest req) {
        ProductResponse created = productService.create(req);
        return ResponseEntity.created(URI.create("/api/products/" + created.id())).body(created);
    }
}

@Service
class ProductService {
    private final ProductRepository repo;

    ProductService(ProductRepository repo) {
        this.repo = repo;
    }

    @Transactional
    public ProductResponse create(ProductRequest req) {
        if (repo.existsBySku(req.sku())) {
            throw new BusinessException(ErrorCode.PRODUCT_SKU_TAKEN);
        }
        return ProductResponse.from(repo.save(Product.from(req)));
    }
}
```

Quy tắc: controller lo HTTP (status, header, map DTO), service lo nghiệp vụ và transaction. Service không chứa `HttpServletRequest` hay `ResponseEntity`.

Validate ở service. Phân vai: DTO + Bean Validation kiểm tra **hình thức** (không trống, đúng định dạng) ở controller; service kiểm tra **nghiệp vụ** cần dữ liệu khác (tồn tại, trạng thái, quan hệ).

```java
@Service
@Validated                                       // bật method validation cho service
class OrderService {

    @Transactional
    public OrderResponse place(@Valid PlaceOrderRequest req) {   // vẫn chạy khi gọi từ nơi khác ngoài controller
        Product product = productRepo.findById(req.productId())
                .orElseThrow(() -> new BusinessException(ErrorCode.PRODUCT_NOT_FOUND));
        if (!product.isActive()) {
            throw new BusinessException(ErrorCode.PRODUCT_INACTIVE);
        }
        if (product.stock() < req.quantity()) {
            throw new BusinessException(ErrorCode.OUT_OF_STOCK);
        }
        ...
    }
}
```

Vì `@Validated` dựa vào proxy, gọi `place` từ chính `OrderService` (`this.place(...)`) sẽ không được validate. Cách thiết kế `BusinessException` và xử lý lỗi tập trung có ở bài [Exception trong Java](/posts/xu-ly-loi-spring-boot).
::::

::::deep[Ví dụ: tạo bean hai cách và inject ba cách]
Tạo bean bằng annotation, và bằng `@Configuration` + `@Bean`:

```java
// Cách 1: annotation
@Service
public class ProductService { ... }

// Cách 2: bỏ @Service ở class, khai báo trong config
public class CategoryService {
    private final CategoryRepository repo;
    public CategoryService(CategoryRepository repo) { this.repo = repo; }
}

@Configuration
public class ServiceConfig {
    @Bean
    public CategoryService categoryService(CategoryRepository repo) {
        return new CategoryService(repo);
    }
}
```

:::pitfall[Vừa @Service vừa @Bean cho một class sinh ra hai bean]{level=junior}
Đừng vừa gắn `@Service` vừa khai báo `@Bean` cho cùng một class: bạn có hai bean cùng kiểu và gặp `NoUniqueBeanDefinitionException` ở chỗ inject.
:::

Inject bằng field, constructor và setter, rồi thử viết unit test cho mỗi controller **không dùng Spring** (`new` trực tiếp với mock):

```java
@RestController
class CategoryController {
    @Autowired
    private CategoryService categoryService;                 // field
}

@RestController
class ProductController {
    private final ProductService productService;             // constructor (khuyên dùng)
    ProductController(ProductService productService) { this.productService = productService; }
}

@RestController
class ReportController {
    private ReportService reportService;

    @Autowired
    void setReportService(ReportService reportService) {     // setter
        this.reportService = reportService;
    }
}
```

Khi viết test bạn sẽ thấy ngay: constructor injection dễ test nhất, còn field injection buộc phải dùng `@InjectMocks` hoặc reflection. Viết các unit test đó với JUnit 5 và Mockito: [unit test với JUnit 5 và Mockito](/posts/unit-test-junit-5-va-mockito).
::::

## 5. Làm việc với AI

**Ý chính:** AI sinh class Spring chạy được rất nhanh; thứ nó hay để lọt là field injection, state trong singleton, self-invocation, và test bật cả context cho việc mà `new` làm được.

**Giao cho AI:** chuyển field injection sang constructor, sinh unit test bằng `new` với bản giả, đọc log startup để tìm vòng phụ thuộc và bean trùng kiểu.

**Tự kiểm trong code AI viết:**

- [ ] Không còn `@Autowired` trên field trong code production; dependency là `private final`, nhận qua constructor.
- [ ] Có `@RequiredArgsConstructor` thì mọi field cần inject đều `final`.
- [ ] Bean singleton không có field giữ state theo request.
- [ ] Không gọi `this.x()` tới method có `@Transactional`/`@Async`/`@Cacheable`; các method đó không `private`/`final`.
- [ ] Không vừa `@Service` vừa `@Bean` cho cùng một class.
- [ ] Unit test của service dùng `new` với fake hoặc mock; `@SpringBootTest` chỉ cho test tích hợp.
- [ ] Không có `@Lazy` hay `allow-circular-references=true` mới thêm để "sửa" lỗi startup.

**Prompt mẫu:**

```text
Đây là package service của một app Spring Boot.
1. Liệt kê mọi field injection và mọi field của singleton giữ state theo request.
2. Chỉ ra mọi lời gọi this.x() tới method có @Transactional, @Async, @Cacheable.
3. Vẽ đồ thị phụ thuộc giữa các bean, đánh dấu vòng nếu có.
4. Với CheckoutService, viết unit test JUnit 5 không dùng Spring: new với PaymentGateway giả.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** duyệt một refactor AI viết, chọn cách gỡ vòng phụ thuộc, đọc một sự cố trộn dữ liệu.

### Bài 1: Duyệt refactor "chỉ đổi sang Lombok, không đổi hành vi"

AI chuyển `OrderService` từ field injection sang `@RequiredArgsConstructor`, báo "context lên bình thường, test xanh". Một ngày sau, `POST /orders` trả 500 ở request đầu tiên. Tìm lỗi, nêu test bắt được nó, rồi sửa.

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
- Lỗi: `pricingService` thiếu `final`, nên Lombok không đưa nó vào constructor và Spring không inject. Context vẫn lên vì không ai đòi bean đó; `NullPointerException` nổ ở lần đầu gọi `place`.
- Test bắt được: unit test gọi `new OrderService(repo, pricing)` không biên dịch, vì constructor Lombok sinh ra chỉ có một tham số; thêm một test khởi động context rồi gọi `POST /orders`.
- Sửa: `private final PricingService pricingService;`. Test "xanh" của AI có lẽ mock cả `OrderService` hoặc không đi qua `place`.
::::

### Bài 2: Chọn cách gỡ vòng phụ thuộc

Sau khi AI thêm tính năng giữ hàng, app không khởi động: `OrderService` cần `InventoryService` để giữ hàng, `InventoryService` cần `OrderService` để huỷ đơn khi hết hàng. AI đưa hai phương án: (A) thêm `@Lazy` vào tham số constructor của `InventoryService`; (B) tách `StockReservation` thành bean thứ ba, và khi hết hàng thì `InventoryService` phát event `OutOfStock` để `OrderService` tự huỷ. Chọn cái nào, khi nào lựa chọn đổi?

::::deep[Lời giải Bài 2]
- Chọn B. Vòng phụ thuộc cho thấy trách nhiệm chia sai: phần giữ hàng dùng chung tách ra bean riêng, chiều "hết hàng thì huỷ đơn" đảo bằng event, nên không còn vòng.
- A chạy được ngay nhưng chỉ hoãn vấn đề: Spring inject proxy lười, vòng vẫn còn trong thiết kế, và lỗi chuyển từ lúc startup sang lần gọi đầu.
- A chấp nhận được khi đang nâng cấp Spring Boot lên 2.6+ và cần app chạy trước, kèm ticket để làm B. Nếu hai class thật ra là một khái niệm, gộp chúng.
::::

### Bài 3: Đọc sự cố trộn dữ liệu

Hai job import CSV chạy cùng lúc: file A có 1.000 dòng, file B có 800 dòng; kết quả là 1.000 dòng của file A cộng 312 dòng của file B lẫn vào. `CsvParser` có `@Scope("prototype")` và giữ danh sách dòng đã đọc trong field; `ImportService` (singleton) nhận `CsvParser` qua constructor. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- Prototype inject vào singleton chỉ được lấy **một lần**, nên cả hai job dùng chung một `CsvParser` và chung danh sách dòng: race condition.
- 15 phút: cho job import chạy tuần tự (một thread), rồi chạy lại file B.
- Sửa gốc: inject `ObjectProvider<CsvParser>` và gọi `getObject()` mỗi lần import (fold "Bean scope"), hoặc làm `CsvParser` stateless, dòng đọc được trả về thay vì giữ trong field.
::::

## Ghi nhớ

- [ ] IoC là nguyên lý, DI là kỹ thuật, Dependency Inversion là chữ D trong SOLID.
- [ ] Constructor injection mặc định; quên `final` với `@RequiredArgsConstructor` thì field giữ `null`.
- [ ] Proxy tạo ở cuối vòng đời: self-invocation và `@PostConstruct` mất `@Transactional`.
- [ ] Singleton phải stateless; cần prototype mới mỗi lần thì dùng `ObjectProvider`.
- [ ] Hai bean cùng kiểu: `@Primary`, `@Qualifier` hoặc inject cả `Map`/`List`.
- [ ] Circular dependency: thiết kế lại, event, `@Lazy`, cuối cùng mới bật lại cấu hình.
- [ ] Duyệt code Spring AI viết theo checklist ở mục 5: field injection, state trong singleton, self-invocation.

Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

::::deep[Tham khảo]
- [Spring Framework 7.0 Release Notes](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.0-Release-Notes): bỏ `javax.annotation`/`javax.inject`, `BeanRegistrar`, mặc định proxy nhất quán và `@Proxyable`.
- [Spring Boot 2.6 Release Notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-2.6-Release-Notes): circular references bị cấm mặc định.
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
