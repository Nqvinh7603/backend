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

Khi một class tự `new` ra những thứ nó cần, nó bị trói chặt vào các class đó: muốn đổi implementation phải sửa code, muốn unit test phải kéo theo cả database thật. **Inversion of Control (IoC)** và **Dependency Injection (DI)** giải quyết đúng chuyện này: class chỉ khai báo "tôi cần gì", còn việc tạo và lắp ráp giao cho một thành phần khác. Trong Spring, thành phần đó là **IoC container** (`ApplicationContext`).

Bài này đi từ khái niệm tới cách Spring container thực sự làm việc: tạo bean, inject, vòng đời, scope, proxy và circular dependency, những thứ phỏng vấn senior hay hỏi.

## 1. Coupling: vấn đề gốc

**Coupling** là mức độ phụ thuộc giữa hai module/đối tượng. Có hai kiểu:

- **Tight coupling** (liên kết chặt): A biết rõ class cụ thể của B, tự tạo B. Khó tách, khó thay, khó test.
- **Loose coupling** (liên kết lỏng): A chỉ biết một abstraction (interface) của B, không quan tâm ai tạo ra B.

Muốn code dễ bảo trì và dễ thay đổi thì phải giảm coupling.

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

`CheckoutService` giờ chỉ phụ thuộc vào abstraction; nhờ đa hình, truyền implementation nào vào cũng chạy. Đây chính là **Dependency Inversion Principle** (chữ D trong SOLID): module cấp cao không phụ thuộc module cấp thấp, cả hai phụ thuộc abstraction.

### Nhưng ai sẽ lắp ráp?

```java
PaymentGateway momo = new MomoGateway(httpClient, momoConfig);
PaymentGateway vnpay = new VnPayGateway(httpClient, vnpayConfig);
CheckoutService checkout = new CheckoutService(momo);
RefundService refund = new RefundService(vnpay, orderRepository);   // lỡ tay truyền nhầm?
```

Khi app có hàng trăm class, tự lắp ráp bằng tay sinh ra ba vấn đề:

1. **Phải tự quản lý** việc tạo, thứ tự tạo, vòng đời (khi nào đóng connection pool?) của mọi object.
2. **Dễ gắn nhầm** object (truyền gateway sai cho service).
3. **Phụ thuộc vòng**: A cần B, B cần A; tạo cái nào trước?

## 2. Inversion of Control

**IoC** là đảo ngược quyền điều khiển: thay vì code của bạn chủ động tạo và gọi mọi thứ, **framework** nắm quyền tạo object, nối chúng với nhau và gọi code của bạn khi cần. Hay được tóm bằng "Hollywood principle": *Don't call us, we'll call you.*

Một hình ảnh dễ nhớ:

- **Cách truyền thống**: bạn cần một chiếc xe máy, nên tự ra tiệm phụ tùng mua máy, khung, bánh rồi về tự lắp. Bạn phải biết mọi chi tiết và thứ tự lắp.
- **Cách IoC**: bạn chỉ nói "tôi cần một chiếc xe máy". **Nhà máy** (IoC container) lo sản xuất từ A tới Z, rồi **giao tận nhà** cho bạn. Việc "giao tận nhà" chính là **dependency injection**; chiếc xe là **dependency**.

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

IoC không chỉ có DI. Các dạng khác: **template method** (framework gọi hook method của bạn), **callback/event listener**, **service locator** (bạn hỏi registry để lấy dependency). DI là dạng phổ biến nhất, và là dạng Spring dùng.

## 3. Dependency Injection và IoC container

- **Dependency Injection**: một cách cụ thể để hiện thực IoC, trong đó dependency được **đưa vào** (inject) object cần nó, thay vì object tự tạo hay tự đi tìm.
- **IoC container**: nơi chứa và quản lý các object để inject vào chỗ cần.

Trong Spring:

- **Bean** là object được container tạo và quản lý. Thường là các module chính: controller, service, repository, config, client.
- **IoC container** của Spring là `ApplicationContext`. Các bean có thể phụ thuộc nhau, container lo hết.
- Khi bean A cần bean B, container tìm B trong context; chưa có thì tạo, có rồi thì lấy ra và inject vào A.

> Đính chính nhỏ: `ApplicationContext` là khái niệm của **Spring Framework**, không riêng gì Spring Boot. Spring Boot chỉ là lớp tự cấu hình (auto-configuration) phía trên, tạo `ApplicationContext` phù hợp cho bạn.

### `BeanFactory` vs `ApplicationContext`

| | `BeanFactory` | `ApplicationContext` |
| --- | --- | --- |
| Vai trò | Interface gốc, chỉ tạo/lấy bean | Mở rộng `BeanFactory` |
| Khởi tạo singleton | Lazy (khi được hỏi) | **Eager** lúc startup (mặc định) |
| Tính năng thêm | | Event, i18n (`MessageSource`), `Environment`/profile, đăng ký `BeanPostProcessor` tự động, resource loading |
| Dùng khi | Gần như không dùng trực tiếp | Mọi app Spring |

Vì singleton được tạo sẵn lúc startup, lỗi cấu hình (thiếu bean, vòng phụ thuộc) lộ ra ngay khi app khởi động thay vì lúc có request đầu tiên. Đó là thiết kế có chủ đích: **fail fast**.

### Component scanning

:::pitfall[@ComponentScan chỉ quét package của class main và package con]{level=junior}
Khi app chạy, Spring quét các package để tìm class được đánh dấu bean. Chính xác hơn: `@SpringBootApplication` bao gồm `@ComponentScan`, chỉ quét **package chứa class main và các package con**, không phải toàn bộ classpath. Đặt class main ở package gốc (`com.example.shop`) là vì vậy. Class nằm ngoài cây đó sẽ không thành bean (lỗi "No qualifying bean" kinh điển).
:::

## 4. Tạo bean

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

Dùng khi việc tạo bean cần nhiều bước, cần tham số cấu hình, hoặc khi bạn **không sửa được source** của class (class trong thư viện, không thể gắn `@Component`). Gom các bean liên quan vào một class cấu hình:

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
**Full mode vs lite mode** (chi tiết senior): class `@Configuration` mặc định (`proxyBeanMethods = true`) được Spring bọc bằng **CGLIB subclass**. Nhờ đó, nếu một method `@Bean` gọi trực tiếp method `@Bean` khác, ví dụ `new MomoGateway(paymentHttpClient(), ...)`, bạn vẫn nhận **cùng một singleton** chứ không tạo object mới. Nếu khai báo `@Bean` trong class `@Component` thường, hoặc `@Configuration(proxyBeanMethods = false)` (lite mode), lời gọi đó chỉ là gọi method Java bình thường và tạo object mới mỗi lần. Spring Boot dùng `proxyBeanMethods = false` cho auto-config để khởi động nhanh hơn; khi đó hãy nhận dependency qua tham số method thay vì gọi method.
:::

## 5. Inject bean vào bean khác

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
Từ Spring 4.3, class chỉ có **một constructor** thì không cần `@Autowired`. Với Lombok, `@RequiredArgsConstructor` + field `final` sinh constructor này giúp bạn.
:::

:::pitfall[`@RequiredArgsConstructor` chỉ inject field `final`, field thường giữ `null`]{level=mid}
Lombok `@RequiredArgsConstructor` chỉ đưa field `final` (và field `@NonNull` chưa gán) vào constructor mà nó sinh ra. Quên `final` ở một dependency (`private PricingService pricingService;`) thì field đó không có trong constructor, Spring không inject, context vẫn khởi động bình thường, và `NullPointerException` chỉ xuất hiện ở request đầu tiên đi qua nhánh dùng field đó. Luôn khai báo dependency là `private final`, và có ít nhất một test khởi động context gọi qua các endpoint chính.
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
| Lộ "quá nhiều dependency" | Bị che giấu | Constructor dài là tín hiệu class đang làm quá nhiều việc | Bị che giấu |
| Phát hiện vòng phụ thuộc | Muộn/che giấu | Báo ngay lúc startup | Muộn/che giấu |
| Dùng khi | Code test, demo | **Mặc định** | Dependency tuỳ chọn hoặc cần đổi sau khi tạo |

Kết luận ngắn gọn cho phỏng vấn: **constructor injection là mặc định**, setter cho dependency tuỳ chọn, tránh field injection trong code production.
:::

### Khi có nhiều bean cùng kiểu

:::tradeoff[Nhiều bean cùng kiểu: @Primary, @Qualifier hay inject cả collection]{level=mid}
Có cả `MomoGateway` và `VnPayGateway` cùng là `PaymentGateway`, inject `PaymentGateway` sẽ lỗi `NoUniqueBeanDefinitionException`. Các cách xử lý:

```java
@Bean @Primary                          // 1. bean mặc định khi không chỉ rõ
PaymentGateway momoGateway(...) { ... }

public RefundService(@Qualifier("vnPayGateway") PaymentGateway gateway) { ... }  // 2. chỉ đích danh

public PaymentRouter(Map<String, PaymentGateway> gateways) { ... }  // 3. lấy tất cả: key = tên bean
public PaymentRouter(List<PaymentGateway> gateways) { ... }         //    hoặc List, sắp theo @Order
```

Cách 3 rất hợp với **strategy pattern**: thêm cổng thanh toán mới chỉ cần thêm một bean, không sửa router.
:::

Bài [Adapter và Factory](/posts/adapter-va-factory-pattern) dùng cách 3 để dựng một registry `Map<ListingType, BookingHandler>` từ `List<BookingHandler>` có kiểm tra trùng và thiếu ngay lúc khởi động, so sánh nó với simple factory bằng `switch`, và chạy thử bẫy `@RequiredArgsConstructor` cùng bẫy inject theo class cha khi các lớp con cũng là bean. Bài đó cũng kể lại hai hình ảnh của khoá học (ông chủ và nhân viên làm pizza, nhà máy lắp xe đạp) để phân biệt Dependency Inversion, IoC và DI.

Dependency không bắt buộc: `Optional<T>`, `@Autowired(required = false)`, hoặc `ObjectProvider<T>` (lazy, có `getIfAvailable()`).

## 6. Vòng đời của bean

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

Những điểm phỏng vấn hay hỏi:

:::pitfall[Dependency inject qua field/setter chưa có trong constructor]{level=mid}
**Trong constructor, dependency inject qua field/setter chưa có**. Logic khởi tạo cần dependency nên đặt ở `@PostConstruct` (hoặc dùng constructor injection).
:::

:::pitfall[Gọi @Transactional từ @PostConstruct của chính bean không có transaction]{level=senior}
**Proxy được tạo ở bước cuối** (`postProcessAfterInitialization`). Trong `@PostConstruct`, bạn đang làm việc với object gốc, nên `@Transactional` gọi từ `@PostConstruct` của chính bean đó không có transaction. Việc khởi động cần transaction nên chạy trong listener `ApplicationReadyEvent`.
:::

- **`BeanFactoryPostProcessor`** sửa *định nghĩa* bean trước khi tạo; **`BeanPostProcessor`** can thiệp vào *instance* sau khi tạo. Hầu hết "phép màu" của Spring (`@Autowired`, `@Async`, `@Transactional`, `@Scheduled`) được hiện thực bằng các post processor này.
- **Prototype bean không được gọi destroy callback**: container tạo xong là giao cho bạn, không quản lý tiếp.

## 7. Bean scope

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

Giữ bean **stateless**: chỉ có field là dependency `final` hoặc cấu hình bất biến. State theo request đi qua tham số method.
:::

### Inject prototype vào singleton

:::pitfall[Prototype inject vào singleton chỉ được lấy một lần]{level=mid}
Singleton chỉ được tạo một lần, nên prototype inject qua constructor cũng chỉ được lấy **một lần**, mất luôn ý nghĩa "mỗi lần một cái mới". Cách đúng:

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

Các lựa chọn khác: method `@Lookup`, hoặc `@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)`. Với `request`/`session` scope inject vào singleton, Spring bắt buộc dùng **scoped proxy**: bạn nhận một proxy, mỗi lần gọi method nó tìm instance đúng của request hiện tại.
:::

## 8. Proxy: chìa khoá của AOP trong Spring

`@Transactional`, `@Async`, `@Cacheable`, `@Validated`, `@PreAuthorize` đều hoạt động theo cùng một cách: Spring không inject object gốc của bạn mà inject một **proxy** bọc ngoài. Proxy chặn lời gọi method, làm việc thêm (mở transaction, đẩy sang thread khác...), rồi gọi tới object thật.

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

| | JDK dynamic proxy | CGLIB proxy |
| --- | --- | --- |
| Cơ chế | Implement cùng interface | Tạo subclass lúc runtime |
| Yêu cầu | Bean phải có interface | Class không `final`, method không `final`/`private` |
| Mặc định | Spring Framework thuần khi có interface | **Spring Boot** (`spring.aop.proxy-target-class=true`) |

Hệ quả quan trọng:

:::pitfall[@Transactional và @Async bị bỏ qua khi self-invocation]{level=mid}
**Self-invocation**: gọi `this.otherMethod()` bên trong cùng class không đi qua proxy, nên `@Transactional`/`@Async` trên `otherMethod` **bị bỏ qua**. Cách sửa: tách sang bean khác (sạch nhất), hoặc inject chính mình qua `@Lazy`/`ObjectProvider` (không đẹp).
:::

:::pitfall[Annotation trên method private hoặc final không có tác dụng với CGLIB proxy]{level=mid}
Annotation proxy-based (`@Transactional`, `@Async`, `@Cacheable`...) trên method **`private`** hoặc **`final`** không có tác dụng với CGLIB (subclass không override được).
:::

- Kiểu runtime của bean là `OrderService$$SpringCGLIB$$0`, không phải `OrderService`. So sánh `getClass()` sẽ sai.

## 9. Circular dependency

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

Với **constructor injection**, Spring không thể tạo được bên nào trước: để tạo `OrderService` cần `InventoryService` đã có, và ngược lại. Kết quả: `BeanCurrentlyInCreationException` ngay lúc startup.

:::til[Ba tầng cache singleton giúp Spring giải circular dependency qua field injection]{level=senior}
Với **field/setter injection**, Spring từng "cứu" được nhờ **ba tầng cache** cho singleton:

1. `singletonObjects`: bean đã hoàn chỉnh.
2. `earlySingletonObjects`: bean đã tạo object nhưng chưa inject xong (early reference).
3. `singletonFactories`: factory để tạo early reference (có thể là proxy nếu bean cần AOP).

Spring tạo `OrderService` bằng constructor rỗng, đưa early reference vào cache, rồi khi tạo `InventoryService` cần `OrderService` thì lấy bản "chưa xong" đó ra inject. Chạy được, nhưng bean có thể bị dùng khi chưa khởi tạo xong.
:::

:::tradeoff[Xử lý circular dependency: thiết kế lại, event, @Lazy hay bật lại allow-circular-references]{level=senior}
Từ **Spring Boot 2.6**, circular reference bị **cấm mặc định** (`spring.main.allow-circular-references=false`), kể cả với field injection. Cách xử lý theo thứ tự ưu tiên:

1. **Thiết kế lại**: vòng phụ thuộc gần như luôn là dấu hiệu sai trách nhiệm. Tách phần dùng chung ra bean thứ ba, hoặc gộp hai class nếu chúng thực ra là một.
2. Dùng **event** (`ApplicationEventPublisher`) để đảo một chiều phụ thuộc.
3. `@Lazy` ở một tham số constructor: Spring inject một proxy lười, chỉ resolve khi dùng lần đầu. Chữa cháy được nhưng che đi vấn đề thiết kế.
4. Bật lại `allow-circular-references=true`: chỉ nên là giải pháp tạm khi nâng cấp phiên bản.
:::

## 10. Các tầng trong project Spring Boot

| Tầng | Trách nhiệm | Bean? |
| --- | --- | --- |
| Controller | Nhận request, map endpoint, gọi service | `@RestController` |
| DTO | Chở dữ liệu giữa các tầng, che field nhạy cảm của entity | Không, là object thường |
| Service | Logic nghiệp vụ, transaction | `@Service` |
| Repository | Truy vấn, thao tác dữ liệu | `@Repository` / interface Spring Data |
| Entity | Ánh xạ bảng trong DB | Không, do JPA quản lý |

Chỉ những thứ **stateless và dùng chung** mới nên là bean. DTO và entity là dữ liệu, được tạo theo từng request, nên không phải bean.

Để giữ đúng hướng phụ thuộc giữa các tầng (controller không gọi thẳng repository, domain không phụ thuộc web), có thể kiểm tra tự động bằng **ArchUnit** trong test thay vì trông vào review bằng mắt.

### Dependency Injection không phải Dependency Inversion

Hai khái niệm có tên giống nhau nhưng trả lời hai câu hỏi khác nhau. **Dependency Injection** là kỹ thuật: ai tạo object và đưa dependency vào (ở đây là Spring, qua constructor). **Dependency Inversion** (chữ D trong SOLID) là nguyên lý: module nghiệp vụ không phụ thuộc module hạ tầng, cả hai phụ thuộc vào abstraction, và abstraction thuộc về phía nghiệp vụ. Có thể dùng DI mà vẫn vi phạm DIP: service nhận qua constructor một `JpaOrderRepository` cụ thể, hay import entity JPA và `JpaRepository`, thì nghiệp vụ vẫn dính vào hạ tầng dù Spring lo việc lắp ráp. Áp dụng DIP nghĩa là đặt interface `OrderRepository` cạnh domain (với method nghiệp vụ cần) và để adapter JPA cài đặt nó. Cách tổ chức codebase quanh nguyên lý này (hexagonal, onion, clean) có ở bài [Kiến trúc codebase: layered, hexagonal, onion, clean](/posts/kien-truc-layered-hexagonal-clean).

## Bài tập

### Bài 1: Tách logic từ controller vào service

Đề (diễn đạt lại): định nghĩa các class service cho pet project và chuyển toàn bộ logic nghiệp vụ đang nằm ở controller sang tầng service.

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

Quy tắc: controller lo HTTP (status, header, map DTO), service lo nghiệp vụ và transaction, không có `HttpServletRequest` hay `ResponseEntity` trong service.

### Bài 2: Tạo bean service theo hai cách

Đề (diễn đạt lại): tạo bean cho các service bằng annotation, và bằng `@Configuration` + `@Bean`.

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
Lưu ý: đừng vừa gắn `@Service` vừa khai báo `@Bean` cho cùng một class, bạn sẽ có hai bean cùng kiểu và gặp `NoUniqueBeanDefinitionException` ở chỗ inject.
:::

### Bài 3: Inject theo ba cách

Đề (diễn đạt lại): inject các bean service bằng field, constructor và setter injection.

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

Sau khi thử cả ba, hãy viết unit test cho mỗi controller **không dùng Spring** (`new` trực tiếp với mock). Bạn sẽ thấy ngay constructor injection dễ test nhất, còn field injection buộc phải dùng `@InjectMocks` hoặc reflection.

### Bài 4: Validate dữ liệu request trong service

Đề (diễn đạt lại): viết code kiểm tra dữ liệu đầu vào của request ở tầng service.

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

Vì `@Validated` dựa vào proxy, gọi `place` từ chính `OrderService` (`this.place(...)`) sẽ không được validate. Xem thêm cách thiết kế `BusinessException` và xử lý lỗi tập trung ở bài [Exception trong Java](/posts/xu-ly-loi-spring-boot).

## Câu hỏi phỏng vấn

### Junior

:::interview[IoC và DI khác nhau thế nào?]{level=junior}

IoC là nguyên lý: quyền tạo và nối các object được đảo từ code của bạn sang framework. DI là một cách hiện thực IoC: dependency được đưa vào object qua constructor/setter/field thay vì object tự tạo. Các cách hiện thực IoC khác: template method, callback, service locator.
:::

:::interview[Bean là gì? ApplicationContext là gì?]{level=junior}

Bean là object do Spring IoC container tạo và quản lý vòng đời. `ApplicationContext` là IoC container của Spring, mở rộng `BeanFactory` với event, i18n, environment/profile và khởi tạo singleton sẵn khi startup.
:::

:::interview[`@Component`, `@Service`, `@Repository` khác nhau gì?]{level=junior}

Cả ba đều đánh dấu bean để component scan tìm thấy. `@Service` chỉ khác về ngữ nghĩa. `@Repository` có thêm tính năng dịch exception của tầng persistence sang `DataAccessException`.
:::

:::interview[Vì sao nên dùng constructor injection?]{level=junior}

Field có thể `final`, dependency bắt buộc được đảm bảo khi tạo object, dễ unit test không cần Spring, constructor dài cảnh báo class làm quá nhiều việc, và vòng phụ thuộc lộ ra ngay lúc startup.
:::

### Mid

:::interview[Khi nào dùng `@Bean` thay vì `@Component`?]{level=mid}

Khi không sửa được source của class (thư viện bên ngoài), khi việc tạo bean cần logic/tham số cấu hình phức tạp, hoặc muốn tạo nhiều bean cùng kiểu với cấu hình khác nhau.
:::

:::interview[Có hai bean cùng implement một interface, inject thế nào?]{level=mid}

`@Primary` cho bean mặc định, `@Qualifier("name")` để chỉ đích danh, hoặc inject `List<T>`/`Map<String, T>` để lấy tất cả (hợp với strategy pattern).
:::

:::interview[Bean singleton có thread-safe không?]{level=mid}

Spring không làm nó thread-safe. Một instance được nhiều thread dùng chung, nên bean phải stateless; state theo request đi qua tham số, hoặc dùng request scope / `ThreadLocal` có dọn dẹp.
:::

:::interview[Kể các bước chính trong vòng đời một bean.]{level=mid}

Đọc definition, chạy `BeanFactoryPostProcessor`, gọi constructor, inject dependency, Aware callbacks, `BeanPostProcessor.before` (gồm `@PostConstruct`), `afterPropertiesSet`/init-method, `BeanPostProcessor.after` (tạo AOP proxy), dùng, rồi `@PreDestroy`/destroy khi đóng context. Prototype không có destroy callback.
:::

### Senior

:::interview[Vì sao `@Transactional` không có tác dụng khi gọi method trong cùng class?]{level=senior}

Transaction được áp bằng proxy bọc ngoài bean. `this.method()` gọi thẳng object thật, không qua proxy, nên không có transaction. Cách sửa: tách method sang bean khác, hoặc dùng `TransactionTemplate`. Tương tự với `@Async`, `@Cacheable`, và với method `private`/`final` khi dùng CGLIB.
:::

:::interview[Spring xử lý circular dependency thế nào?]{level=senior}

Với constructor injection: không xử lý được, ném `BeanCurrentlyInCreationException`. Với field/setter: ba tầng cache singleton cho phép inject early reference. Từ Boot 2.6 bị cấm mặc định. Cách đúng là thiết kế lại (tách bean thứ ba, dùng event); `@Lazy` chỉ là chữa cháy.
:::

:::interview[Inject prototype bean vào singleton thì chuyện gì xảy ra?]{level=senior}

Prototype chỉ được lấy một lần khi tạo singleton, nên luôn là cùng một instance. Dùng `ObjectProvider<T>.getObject()`, `@Lookup` hoặc scoped proxy để mỗi lần lấy được instance mới.
:::

:::interview[`@Configuration` khác gì `@Component` chứa method `@Bean`?]{level=senior}

`@Configuration` (full mode) được CGLIB proxy, nên gọi method `@Bean` từ method khác vẫn trả cùng singleton. Trong `@Component` hoặc `proxyBeanMethods = false` (lite mode), lời gọi đó tạo object mới. Lite mode khởi động nhanh hơn, nhưng phải lấy dependency qua tham số method.
:::

:::interview[DI giúp gì cho việc test và cho kiến trúc dài hạn?]{level=senior}

Test: thay dependency bằng mock/fake mà không cần container hay hạ tầng thật. Kiến trúc: code phụ thuộc vào abstraction, đổi implementation (DB, cổng thanh toán, cache) bằng cấu hình; kết hợp với kiểm tra kiến trúc tự động (ArchUnit) để giữ ranh giới giữa các tầng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| inversion of control | /ɪnˈvɜːrʒən/ | đảo ngược quyền điều khiển | "With inversion of control, the framework creates objects and calls my code." |
| dependency injection | /dɪˈpɛndənsi ɪnˈdʒɛkʃən/ | tiêm phụ thuộc | "Dependency injection lets me swap implementations without touching the class." |
| coupling | /ˈkʌplɪŋ/ | độ phụ thuộc | "Depending on an interface keeps the coupling loose." |
| container | /kənˈteɪnər/ | bộ chứa, quản lý bean | "The container wires beans together at startup." |
| bean | /biːn/ | đối tượng do Spring quản lý | "Only stateless, shared components should be beans." |
| wire / wiring | /waɪər/ | nối các bean lại với nhau | "Spring wires the repository into the service through the constructor." |
| eager / lazy initialization | /ˈiːɡər/ /ˈleɪzi/ | khởi tạo sớm / lười | "Singletons are eagerly initialized, so misconfiguration fails fast at startup." |
| scope | /skoʊp/ | phạm vi | "Prototype scope gives you a new instance every time you ask." |
| lifecycle | /ˈlaɪfˌsaɪkəl/ | vòng đời | "The AOP proxy is created late in the bean lifecycle." |
| proxy | /ˈprɒksi/ | đối tượng đại diện | "@Transactional works through a proxy that wraps the bean." |
| self-invocation | /sɛlf ˌɪnvəˈkeɪʃən/ | tự gọi method nội bộ | "Self-invocation bypasses the proxy, so the annotation is ignored." |
| circular dependency | /ˈsɜːrkjələr/ | phụ thuộc vòng | "A circular dependency is usually a sign of misplaced responsibilities." |
| qualifier | /ˈkwɒlɪfaɪər/ | định danh bean | "When two beans share a type, I use a qualifier or a primary bean." |
| stateless | /ˈsteɪtləs/ | không giữ trạng thái | "Singleton beans must be stateless to be thread-safe." |
| boilerplate | /ˈbɔɪlərpleɪt/ | code lặp khuôn mẫu | "Constructor injection with Lombok removes most of the boilerplate." |
| testability | /ˌtɛstəˈbɪləti/ | khả năng kiểm thử | "Constructor injection improves testability because I can pass mocks directly." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
