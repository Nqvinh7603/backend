---
title: "IoC và Dependency Injection: Spring container hoạt động thế nào"
description: "Từ coupling, IoC, DI đến ApplicationContext, các cách tạo và inject bean, vòng đời bean, scope, proxy và circular dependency trong Spring."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [dependency-injection, constructor-injection, bean-lifecycle, bean-scope, spring-proxy, circular-dependency]
---

Class tự `new` mọi thứ nó cần thì bị trói chặt vào các class đó: đổi implementation phải sửa code, unit test phải kéo theo database thật. **IoC** và **DI** gỡ trói: class chỉ khai báo "tôi cần gì", còn **IoC container** của Spring (`ApplicationContext`) tạo và lắp ráp. Đọc xong, bạn giải thích được cách container tạo, inject, quản lý vòng đời, scope, proxy và circular dependency của bean.

:::summary
- IoC là nguyên lý (framework nắm quyền tạo và nối object); DI là cách hiện thực nó (dependency được đưa vào object).
- Bean = object do container tạo và quản lý. Singleton được tạo sẵn lúc startup, nên lỗi cấu hình lộ ra ngay (fail fast).
- Constructor injection là mặc định: field `final`, test bằng `new`, vòng phụ thuộc báo ngay lúc startup.
- Singleton dùng chung cho mọi thread, nên phải stateless. Prototype inject vào singleton chỉ được lấy một lần.
- `@Transactional`, `@Async`, `@Cacheable` chạy qua proxy. Bẫy số 1: gọi `this.method()` trong cùng class không qua proxy, annotation bị bỏ qua.
- Circular dependency: constructor injection báo lỗi, từ Boot 2.6 bị cấm mặc định; cách đúng là thiết kế lại.

**Hình dung:** container là nhà máy giao xe tận nhà: bạn chỉ nói "tôi cần xe máy", nhà máy lo sản xuất, lắp ráp và giao tới.
:::

::::sheet
### IoC và DI
**IoC** là nguyên lý: framework nắm quyền tạo và nối object ("Don't call us, we'll call you"). **DI** là cách hiện thực: dependency được đưa vào object thay vì object tự `new`.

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
- IoC là nguyên lý, DI là một cách hiện thực.
- Constructor injection mặc định, field `final`.
- Singleton bean phải stateless.
- Circular dependency: thiết kế lại, đừng bật lại cho phép.
### Điểm phỏng vấn
- IoC khác DI? → IoC là nguyên lý, DI là cách hiện thực.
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


## 1. Coupling: vấn đề gốc

**Ý chính:** coupling là mức độ phụ thuộc giữa hai module. Class phụ thuộc vào interface và nhận dependency từ bên ngoài thì dễ thay, dễ test; class tự `new` class cụ thể thì không.

- **Tight coupling** (liên kết chặt): A biết class cụ thể của B và tự tạo B.
- **Loose coupling** (liên kết lỏng): A chỉ biết interface của B, không quan tâm ai tạo ra B.

### Tight coupling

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

Muốn thêm VNPay? Sửa `CheckoutService`. Muốn test `checkout` mà không gọi Momo thật? Gần như không thể.

### Loose coupling qua interface + constructor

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

Nhờ đa hình, truyền implementation nào vào cũng chạy. Đây là **Dependency Inversion Principle** (chữ D trong SOLID): module cấp cao và cấp thấp cùng phụ thuộc vào abstraction.

### Nhưng ai sẽ lắp ráp?

```java
PaymentGateway momo = new MomoGateway(httpClient, momoConfig);
PaymentGateway vnpay = new VnPayGateway(httpClient, vnpayConfig);
CheckoutService checkout = new CheckoutService(momo);
RefundService refund = new RefundService(vnpay, orderRepository);   // lỡ tay truyền nhầm?
```

Với hàng trăm class, lắp bằng tay sinh ba vấn đề: tự quản lý thứ tự tạo và vòng đời (khi nào đóng connection pool?), dễ truyền nhầm object, và phụ thuộc vòng (A cần B, B cần A, tạo cái nào trước?).

## 2. Inversion of Control

**Ý chính:** IoC đảo quyền điều khiển: framework tạo object, nối chúng với nhau và gọi code của bạn khi cần ("Don't call us, we'll call you").

- **Truyền thống**: cần xe máy thì tự mua máy, khung, bánh rồi về tự lắp, phải biết mọi chi tiết và thứ tự lắp.
- **IoC**: bạn chỉ nói "tôi cần xe máy", **nhà máy** (IoC container) sản xuất rồi **giao tận nhà**. Giao tận nhà là **dependency injection**, chiếc xe là **dependency**.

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

Ngoài DI, IoC còn có: **template method** (framework gọi hook method của bạn), **callback/event listener**, **service locator** (bạn hỏi một registry để lấy dependency). Spring dùng DI, dạng phổ biến nhất.

## 3. Dependency Injection và IoC container

**Ý chính:** DI là đưa dependency vào object thay vì để object tự tạo hay tự đi tìm. Trong Spring, container là `ApplicationContext`, và object nó quản lý gọi là bean.

- **Bean**: object do container tạo và quản lý, thường là controller, service, repository, config, client.
- Khi bean A cần bean B, container tìm B trong context: chưa có thì tạo, có rồi thì lấy ra inject vào A.
- `ApplicationContext` thuộc **Spring Framework**, không riêng Spring Boot. Boot chỉ tự cấu hình (auto-configuration) và tạo context cho bạn.

### `BeanFactory` vs `ApplicationContext`

`ApplicationContext` mở rộng `BeanFactory` và tạo sẵn mọi singleton lúc startup. Nhờ vậy lỗi cấu hình (thiếu bean, vòng phụ thuộc) lộ ra lúc khởi động, không đợi request đầu tiên: **fail fast** có chủ đích.

::::deep[Bảng so sánh BeanFactory và ApplicationContext]
| | `BeanFactory` | `ApplicationContext` |
| --- | --- | --- |
| Vai trò | Interface gốc, chỉ tạo/lấy bean | Mở rộng `BeanFactory` |
| Khởi tạo singleton | Lazy (khi được hỏi) | **Eager** lúc startup (mặc định) |
| Tính năng thêm | | Event, i18n (`MessageSource`), `Environment`/profile, đăng ký `BeanPostProcessor` tự động, resource loading |
| Dùng khi | Gần như không dùng trực tiếp | Mọi app Spring |
::::

### Component scanning

:::pitfall[@ComponentScan chỉ quét package của class main và package con]{level=junior}
`@SpringBootApplication` bao gồm `@ComponentScan`, chỉ quét **package chứa class main và các package con**, không phải toàn bộ classpath. Vì vậy class main đặt ở package gốc (`com.example.shop`). Class nằm ngoài cây đó không thành bean, gây lỗi "No qualifying bean" kinh điển.
:::

## 4. Tạo bean

**Ý chính:** class của mình thì gắn stereotype annotation (`@Service`...); class thư viện hoặc bean cần nhiều bước tạo thì khai báo method `@Bean` trong class `@Configuration`.

### Cách 1: stereotype annotation

```java
@Service
public class CheckoutService { ... }
```

| Annotation | Dùng cho | Khác biệt thật |
| --- | --- | --- |
| `@Component` | Bean chung chung | Gốc của các stereotype |
| `@Service` | Tầng nghiệp vụ | Chỉ là tên gọi, giúp đọc code |
| `@Repository` | Tầng truy cập dữ liệu | Bật **dịch exception** của JDBC/JPA thành `DataAccessException` của Spring |
| `@Controller` / `@RestController` | Tầng web | Được `DispatcherServlet` nhận diện để map request |
| `@Configuration` | Class chứa định nghĩa bean | Được CGLIB proxy (xem dưới) |

### Cách 2: `@Configuration` + `@Bean`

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

Tham số của method `@Bean` cũng được inject. Tên bean mặc định là tên method.

:::tradeoff[@Configuration full mode hay lite mode (proxyBeanMethods)]{level=senior}
`@Configuration` mặc định (`proxyBeanMethods = true`, full mode) được bọc bằng **CGLIB subclass** (class con sinh lúc runtime). Nhờ đó, method `@Bean` gọi thẳng method `@Bean` khác, ví dụ `new MomoGateway(paymentHttpClient(), ...)`, vẫn nhận **cùng một singleton**.

`@Bean` trong `@Component` thường hoặc `@Configuration(proxyBeanMethods = false)` (lite mode) thì lời gọi đó là gọi method Java bình thường, tạo object mới mỗi lần. Spring Boot dùng lite mode cho auto-config để khởi động nhanh hơn; khi đó nhận dependency qua tham số method thay vì gọi method.
:::

## 5. Inject bean vào bean khác

**Ý chính:** có ba cách inject: field, constructor, setter. Constructor injection là mặc định; setter cho dependency tuỳ chọn; tránh field injection trong code production.

### Field injection

```java
@Service
public class ReportService {
    @Autowired
    private OrderRepository orderRepository;
}
```

### Constructor injection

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
Từ Spring 4.3, class chỉ có **một constructor** thì không cần `@Autowired`. Với Lombok, `@RequiredArgsConstructor` cộng field `final` sinh sẵn constructor này.
:::

:::pitfall[`@RequiredArgsConstructor` chỉ inject field `final`, field thường giữ `null`]{level=mid}
Lombok chỉ đưa field `final` (và field `@NonNull` chưa gán) vào constructor. Quên `final` (`private PricingService pricingService;`) thì Spring không inject, context vẫn khởi động bình thường, và `NullPointerException` chỉ nổ ở request đầu tiên đi qua nhánh dùng field đó.

Luôn khai báo dependency là `private final`, và có ít nhất một test khởi động context gọi qua các endpoint chính.
:::

### Setter injection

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

### So sánh

:::tradeoff[Field, constructor hay setter injection]{level=mid}
| | Field | Constructor | Setter |
| --- | --- | --- | --- |
| Field `final`, immutable | Không | **Có** | Không |
| Dependency bắt buộc được đảm bảo | Không (có thể null nếu tạo ngoài Spring) | **Có**: thiếu thì không tạo được object | Không |
| Test không cần Spring | Khó (phải dùng reflection) | **Dễ**: `new ReportService(mockRepo)` | Được |
| Lộ "quá nhiều dependency" | Bị che giấu | Constructor dài là tín hiệu class làm quá nhiều việc | Bị che giấu |
| Phát hiện vòng phụ thuộc | Muộn/che giấu | Báo ngay lúc startup | Muộn/che giấu |
| Dùng khi | Code test, demo | **Mặc định** | Dependency tuỳ chọn hoặc cần đổi sau khi tạo |
:::

### Khi có nhiều bean cùng kiểu

:::tradeoff[Nhiều bean cùng kiểu: @Primary, @Qualifier hay inject cả collection]{level=mid}
`MomoGateway` và `VnPayGateway` cùng là `PaymentGateway`, nên inject `PaymentGateway` sẽ lỗi `NoUniqueBeanDefinitionException`. Ba cách xử lý:

```java
@Bean @Primary                          // 1. bean mặc định khi không chỉ rõ
PaymentGateway momoGateway(...) { ... }

public RefundService(@Qualifier("vnPayGateway") PaymentGateway gateway) { ... }  // 2. chỉ đích danh

public PaymentRouter(Map<String, PaymentGateway> gateways) { ... }  // 3. lấy tất cả: key = tên bean
public PaymentRouter(List<PaymentGateway> gateways) { ... }         //    hoặc List, sắp theo @Order
```

Cách 3 hợp với **strategy pattern**: thêm cổng thanh toán mới chỉ cần thêm một bean, không sửa router.
:::

Bài [Adapter và Factory](/posts/adapter-va-factory-pattern) dùng cách 3 để dựng registry `Map<ListingType, BookingHandler>` có kiểm tra trùng/thiếu lúc khởi động.

::::deep[Bài Adapter và Factory còn có gì]
Bài đó dựng registry từ `List<BookingHandler>`, so nó với simple factory bằng `switch`, chạy thử bẫy `@RequiredArgsConstructor` và bẫy inject theo class cha khi các lớp con cũng là bean. Nó cũng kể hai hình ảnh của khoá học (ông chủ và nhân viên làm pizza, nhà máy lắp xe đạp) để phân biệt Dependency Inversion, IoC và DI.
::::

Dependency không bắt buộc: `Optional<T>`, `@Autowired(required = false)`, hoặc `ObjectProvider<T>` (lấy lười, có `getIfAvailable()`).

## 6. Vòng đời của bean

**Ý chính:** container đọc định nghĩa bean, gọi constructor, inject, chạy các callback khởi tạo (`@PostConstruct`), **rồi mới** bọc AOP proxy; khi context đóng thì gọi `@PreDestroy`.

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

- **`BeanFactoryPostProcessor`** sửa *định nghĩa* bean trước khi tạo. **`BeanPostProcessor`** can thiệp vào *instance* sau khi tạo. Phần lớn "phép màu" của Spring (`@Autowired`, `@Async`, `@Transactional`, `@Scheduled`) chạy bằng các post processor này.
- **Prototype bean không có destroy callback**: container tạo xong là giao cho bạn, không quản lý tiếp.

:::pitfall[Dependency inject qua field/setter chưa có trong constructor]{level=mid}
Trong constructor, dependency inject qua field/setter **chưa có**. Logic khởi tạo cần dependency đặt ở `@PostConstruct`, hoặc dùng constructor injection.
:::

:::pitfall[Gọi @Transactional từ @PostConstruct của chính bean không có transaction]{level=senior}
Proxy được tạo ở **bước cuối** (`postProcessAfterInitialization`). Trong `@PostConstruct` bạn đang làm việc với object gốc, nên `@Transactional` gọi từ đó không có transaction. Việc khởi động cần transaction nên chạy trong listener `ApplicationReadyEvent`.
:::

## 7. Bean scope

**Ý chính:** scope quyết định container tạo bao nhiêu instance của một bean. Mặc định là singleton: một instance cho mỗi container, dùng chung cho mọi thread.

| Scope | Số instance | Ghi chú |
| --- | --- | --- |
| `singleton` (mặc định) | Một instance cho mỗi bean definition **trong một container** | Không phải singleton toàn JVM như design pattern |
| `prototype` | Mỗi lần lấy/inject tạo mới | Không có destroy callback |
| `request` | Một instance mỗi HTTP request | Chỉ có trong web app |
| `session` | Một instance mỗi HTTP session | |
| `application` | Một instance mỗi `ServletContext` | |
| `websocket` | Một instance mỗi WebSocket session | |

### Singleton phải thread-safe

:::pitfall[Singleton bean giữ state theo request trong field gây race condition]{level=mid}
Bean singleton được **mọi request dùng chung** trên nhiều thread. Đừng giữ state theo request trong field:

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

Giữ bean **stateless**: field chỉ là dependency `final` hoặc cấu hình bất biến. State theo request đi qua tham số method.
:::

### Inject prototype vào singleton

:::pitfall[Prototype inject vào singleton chỉ được lấy một lần]{level=mid}
Singleton chỉ được tạo một lần, nên prototype inject qua constructor cũng chỉ được lấy **một lần**, mất ý nghĩa "mỗi lần một cái mới". Cách đúng:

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

Lựa chọn khác: method `@Lookup`, hoặc `@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)`. Bean `request`/`session` inject vào singleton thì Spring bắt buộc dùng **scoped proxy**: mỗi lần gọi method, proxy tìm instance đúng của request hiện tại.
:::

## 8. Proxy: chìa khoá của AOP trong Spring

**Ý chính:** với `@Transactional`, `@Async`, `@Cacheable`, `@Validated`, `@PreAuthorize`, Spring inject một **proxy** bọc ngoài bean. Proxy chặn lời gọi, làm việc thêm (mở transaction, đẩy sang thread khác...) rồi gọi object thật; lời gọi không qua proxy thì không có việc thêm đó.

Proxy giống thư ký trước phòng giám đốc: khách gọi qua thư ký thì được ghi sổ, giám đốc tự gọi chính mình thì không.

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
**Self-invocation** (gọi `this.otherMethod()` trong cùng class) không đi qua proxy, nên `@Transactional`/`@Async` trên `otherMethod` **bị bỏ qua**. Cách sửa: tách sang bean khác (sạch nhất), hoặc inject chính mình qua `@Lazy`/`ObjectProvider` (không đẹp). Với `@Async`, lỗi này không báo gì mà method chỉ lặng lẽ chạy đồng bộ trên thread của caller; xem [bài CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo).
:::

:::pitfall[Annotation trên method private hoặc final không có tác dụng với CGLIB proxy]{level=mid}
Annotation dựa trên proxy (`@Transactional`, `@Async`, `@Cacheable`...) trên method **`private`** hoặc **`final`** không có tác dụng với CGLIB, vì subclass không override được các method đó.
:::

::::deep[JDK dynamic proxy và CGLIB proxy]
| | JDK dynamic proxy | CGLIB proxy |
| --- | --- | --- |
| Cơ chế | Implement cùng interface | Tạo subclass lúc runtime |
| Yêu cầu | Bean phải có interface | Class không `final`, method không `final`/`private` |
| Mặc định | Spring Framework thuần khi có interface | **Spring Boot** (`spring.aop.proxy-target-class=true`) |

Kiểu runtime của bean là `OrderService$$SpringCGLIB$$0`, không phải `OrderService`, nên so sánh `getClass()` sẽ sai.
::::

## 9. Circular dependency

**Ý chính:** A cần B và B cần A qua constructor thì Spring không tạo được bên nào trước, báo `BeanCurrentlyInCreationException` ngay lúc startup. Vòng phụ thuộc gần như luôn là dấu hiệu chia trách nhiệm sai.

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

::::deep[Ba tầng cache singleton: cách Spring từng "cứu" field injection]
:::til[Ba tầng cache singleton giúp Spring giải circular dependency qua field injection]{level=senior}
Với **field/setter injection**, Spring từng giải được vòng nhờ **ba tầng cache** cho singleton:

1. `singletonObjects`: bean đã hoàn chỉnh.
2. `earlySingletonObjects`: bean đã tạo object nhưng chưa inject xong (early reference).
3. `singletonFactories`: factory tạo early reference (có thể là proxy nếu bean cần AOP).

Spring tạo `OrderService` bằng constructor rỗng, đưa early reference vào cache. Khi tạo `InventoryService` cần `OrderService`, nó lấy bản "chưa xong" đó ra inject. Chạy được, nhưng bean có thể bị dùng khi chưa khởi tạo xong.
:::
::::

:::tradeoff[Xử lý circular dependency: thiết kế lại, event, @Lazy hay bật lại allow-circular-references]{level=senior}
Từ **Spring Boot 2.6**, circular reference bị **cấm mặc định** (`spring.main.allow-circular-references=false`), kể cả với field injection. Thứ tự ưu tiên:

1. **Thiết kế lại**: tách phần dùng chung ra bean thứ ba, hoặc gộp hai class nếu thực ra chúng là một.
2. Dùng **event** (`ApplicationEventPublisher`) để đảo một chiều phụ thuộc.
3. `@Lazy` ở một tham số constructor: Spring inject proxy lười, chỉ resolve khi dùng lần đầu. Chữa cháy được nhưng che vấn đề thiết kế.
4. Bật lại `allow-circular-references=true`: chỉ là giải pháp tạm khi nâng cấp phiên bản.
:::

## 10. Các tầng trong project Spring Boot

**Ý chính:** chỉ thứ **stateless và dùng chung** mới là bean (controller, service, repository). DTO và entity là dữ liệu tạo theo từng request, không phải bean.

| Tầng | Trách nhiệm | Bean? |
| --- | --- | --- |
| Controller | Nhận request, map endpoint, gọi service | `@RestController` |
| DTO | Chở dữ liệu giữa các tầng, che field nhạy cảm của entity | Không, là object thường |
| Service | Logic nghiệp vụ, transaction | `@Service` |
| Repository | Truy vấn, thao tác dữ liệu | `@Repository` / interface Spring Data |
| Entity | Ánh xạ bảng trong DB | Không, do JPA quản lý |

Hướng phụ thuộc giữa các tầng (controller không gọi thẳng repository, domain không phụ thuộc web) nên kiểm bằng **ArchUnit** trong test, không trông vào review bằng mắt.

### Dependency Injection không phải Dependency Inversion

- **Dependency Injection** là kỹ thuật: ai tạo object và đưa dependency vào (ở đây là Spring, qua constructor).
- **Dependency Inversion** (chữ D trong SOLID) là nguyên lý: nghiệp vụ không phụ thuộc hạ tầng; cả hai phụ thuộc abstraction, và abstraction thuộc về phía nghiệp vụ.

Dùng DI vẫn có thể vi phạm DIP: service nhận `JpaOrderRepository` cụ thể, hay import entity JPA và `JpaRepository`, thì nghiệp vụ vẫn dính hạ tầng. Áp dụng DIP: đặt interface `OrderRepository` cạnh domain, để adapter JPA cài đặt nó. Cách tổ chức codebase quanh nguyên lý này có ở bài [Kiến trúc codebase: layered, hexagonal, onion, clean](/posts/kien-truc-layered-hexagonal-clean).

## Bài tập

### Bài 1: Tách logic từ controller vào service

Đề (diễn đạt lại): định nghĩa các class service cho pet project và chuyển toàn bộ logic nghiệp vụ đang nằm ở controller sang tầng service.

::::deep[Lời giải bài 1]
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
::::

### Bài 2: Tạo bean service theo hai cách

Đề (diễn đạt lại): tạo bean cho các service bằng annotation, và bằng `@Configuration` + `@Bean`.

::::deep[Lời giải bài 2]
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
::::

### Bài 3: Inject theo ba cách

Đề (diễn đạt lại): inject các bean service bằng field, constructor và setter injection. Sau đó viết unit test cho mỗi controller **không dùng Spring** (`new` trực tiếp với mock).

::::deep[Lời giải bài 3]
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

### Bài 4: Validate dữ liệu request trong service

Đề (diễn đạt lại): viết code kiểm tra dữ liệu đầu vào của request ở tầng service.

::::deep[Lời giải bài 4]
Phân vai: DTO + Bean Validation kiểm tra **hình thức** (không trống, đúng định dạng) ở controller; service kiểm tra **nghiệp vụ** cần dữ liệu khác (tồn tại, trạng thái, quan hệ).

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

## Ghi nhớ

- Phân biệt được IoC, DI và Dependency Inversion bằng một câu mỗi cái.
- Giải thích được vì sao constructor injection là mặc định, và bẫy quên `final` với `@RequiredArgsConstructor`.
- Biết proxy được tạo ở bước nào của vòng đời, và vì sao self-invocation hay `@PostConstruct` làm mất `@Transactional`.
- Biết khi nào singleton gây race condition và cách lấy prototype mới mỗi lần từ singleton.
- Biết xử lý circular dependency theo thứ tự: thiết kế lại, event, `@Lazy`, bật lại cấu hình.

## Câu hỏi phỏng vấn

### Junior

:::interview[IoC và DI khác nhau thế nào?]{level=junior}
**IoC là nguyên lý (framework nắm quyền tạo và nối object), DI là một cách hiện thực nó.**

Với DI, dependency được đưa vào object qua constructor/setter/field thay vì object tự tạo. Các cách hiện thực IoC khác: template method, callback, service locator.
:::

:::interview[Bean là gì? ApplicationContext là gì?]{level=junior}
**Bean là object do Spring IoC container tạo và quản lý vòng đời; `ApplicationContext` chính là container đó.**

`ApplicationContext` mở rộng `BeanFactory` với event, i18n, environment/profile và khởi tạo singleton sẵn khi startup.
:::

:::interview[`@Component`, `@Service`, `@Repository` khác nhau gì?]{level=junior}
**Cả ba đều đánh dấu bean để component scan tìm thấy; chỉ `@Repository` có thêm hành vi.**

`@Service` chỉ khác về ngữ nghĩa. `@Repository` dịch exception của tầng persistence sang `DataAccessException`.
:::

:::interview[Vì sao nên dùng constructor injection?]{level=junior}
**Vì dependency bắt buộc được đảm bảo ngay khi tạo object và class test được không cần Spring.**

Thêm nữa: field có thể `final`, constructor dài cảnh báo class làm quá nhiều việc, và vòng phụ thuộc lộ ra ngay lúc startup.
:::

### Mid

:::interview[Khi nào dùng `@Bean` thay vì `@Component`?]{level=mid}
**Khi không sửa được source của class (thư viện bên ngoài).**

Hoặc khi tạo bean cần logic/tham số cấu hình phức tạp, hoặc cần nhiều bean cùng kiểu với cấu hình khác nhau.
:::

:::interview[Có hai bean cùng implement một interface, inject thế nào?]{level=mid}
**`@Primary` cho bean mặc định, `@Qualifier("name")` để chỉ đích danh.**

Hoặc inject `List<T>`/`Map<String, T>` để lấy tất cả, hợp với strategy pattern.
:::

:::interview[Bean singleton có thread-safe không?]{level=mid}
**Không, Spring không làm nó thread-safe; bean phải stateless.**

Một instance được nhiều thread dùng chung. State theo request đi qua tham số, hoặc dùng request scope / `ThreadLocal` có dọn dẹp.
:::

:::interview[Kể các bước chính trong vòng đời một bean.]{level=mid}
**Đọc definition, tạo, inject, khởi tạo, bọc proxy, dùng, huỷ.**

Chi tiết: đọc definition, chạy `BeanFactoryPostProcessor`, gọi constructor, inject dependency, Aware callbacks, `BeanPostProcessor.before` (gồm `@PostConstruct`), `afterPropertiesSet`/init-method, `BeanPostProcessor.after` (tạo AOP proxy), dùng, rồi `@PreDestroy`/destroy khi đóng context. Prototype không có destroy callback.
:::

### Senior

:::interview[Vì sao `@Transactional` không có tác dụng khi gọi method trong cùng class?]{level=senior}
**Vì transaction được áp bằng proxy bọc ngoài bean, còn `this.method()` gọi thẳng object thật.**

Cách sửa: tách method sang bean khác, hoặc dùng `TransactionTemplate`. Tương tự với `@Async`, `@Cacheable`, và với method `private`/`final` khi dùng CGLIB.
:::

:::interview[Spring xử lý circular dependency thế nào?]{level=senior}
**Constructor injection thì không xử lý được (`BeanCurrentlyInCreationException`); cách đúng là thiết kế lại.**

Với field/setter, ba tầng cache singleton cho phép inject early reference, nhưng từ Boot 2.6 bị cấm mặc định. Sửa bằng cách tách bean thứ ba hoặc dùng event; `@Lazy` chỉ là chữa cháy.
:::

:::interview[Inject prototype bean vào singleton thì chuyện gì xảy ra?]{level=senior}
**Prototype chỉ được lấy một lần khi tạo singleton, nên luôn là cùng một instance.**

Dùng `ObjectProvider<T>.getObject()`, `@Lookup` hoặc scoped proxy để mỗi lần lấy được instance mới.
:::

:::interview[`@Configuration` khác gì `@Component` chứa method `@Bean`?]{level=senior}
**`@Configuration` (full mode) được CGLIB proxy, nên gọi method `@Bean` từ method khác vẫn trả cùng singleton.**

Trong `@Component` hoặc `proxyBeanMethods = false` (lite mode), lời gọi đó tạo object mới. Lite mode khởi động nhanh hơn, nhưng phải lấy dependency qua tham số method.
:::

:::interview[DI giúp gì cho việc test và cho kiến trúc dài hạn?]{level=senior}
**Test: thay dependency bằng mock/fake mà không cần container hay hạ tầng thật. Kiến trúc: code phụ thuộc abstraction nên đổi implementation bằng cấu hình.**

Đổi được DB, cổng thanh toán, cache mà không sửa nghiệp vụ; kết hợp kiểm tra kiến trúc tự động (ArchUnit) để giữ ranh giới giữa các tầng.
:::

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

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
