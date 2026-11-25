---
title: "Spring AOP và BeanPostProcessor: proxy, pointcut và thứ tự advice"
description: "Spring AOP chạy bằng proxy do một BeanPostProcessor tạo ra: aspect, pointcut, năm loại advice và thứ tự chạy đo trên Spring 7, nhiều aspect với @Order, AspectJ khác gì, BeanPostProcessor và BeanFactoryPostProcessor, vì sao bean bị inject vào BPP mất proxy."
date: 2026-11-19
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-aop, proxy, bean-post-processor, aspectj, pointcut]
---

`@Transactional`, `@Async`, `@Cacheable` hay aspect log tự viết đều chạy qua proxy: bài này nói ai tạo proxy, lúc nào, advice nào chạy trước, và vì sao aspect "không chạy". Nên đọc trước phần proxy và vòng đời bean trong [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

:::summary
- AOP gom việc lặp (log, transaction, phân quyền, đo giờ) vào **aspect**; Spring cài bằng **proxy** bọc bean.
- Chỉ chặn **lời gọi qua proxy**: không chặn `this.method()`, method `private`/`final`/`static`, constructor, field.
- Một aspect: `@Around` → `@Before` → method → `@AfterReturning`/`@AfterThrowing` → `@After` → `@Around` (sau).
- Nhiều aspect: `@Order` nhỏ hơn bọc ngoài cùng; retry phải ở ngoài `@Transactional`.
- BFPP sửa **định nghĩa** bean; **BeanPostProcessor** (BPP) sửa hoặc thay **instance**, proxy sinh ở `postProcessAfterInitialization` của `AnnotationAwareAspectJAutoProxyCreator`.
- Bẫy số 1: bean inject vào BPP bị tạo sớm nên **mất** mọi aspect, chỉ có một dòng WARN.

**Hình dung:** proxy là lễ tân trước phòng làm việc: khách đi qua lễ tân thì được ghi sổ, kiểm thẻ; người trong phòng nói với nhau thì lễ tân không biết.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  BD[BeanDefinition] --> BF[BFPP sửa định nghĩa]
  BF --> NEW[Tạo instance + inject]
  NEW --> B1[BPP before + @PostConstruct]
  B1 --> INIT[afterPropertiesSet, init-method]
  INIT --> B2[BPP after: auto-proxy creator]
  B2 --> PX[Proxy vào context]
  C[Caller] --> PX
  PX --> ADV[Chuỗi advice theo @Order]
  ADV --> T[Object thật]
  T -. "this.method()" .-> T
```

::::sheet
### AOP và từ vựng
**Aspect** gom việc lặp ở nhiều method (log, transaction, phân quyền) vào một chỗ. **Pointcut** chọn chạy ở đâu, **advice** là chạy gì.

```java
@Aspect @Component
class TimingAspect {
  @Around("@annotation(com.shop.Timed)")
  Object time(ProceedingJoinPoint pjp)
      throws Throwable {
    long t0 = System.nanoTime();
    try { return pjp.proceed(); }
    finally { log(System.nanoTime() - t0); }
  }
}
```

### Proxy được tạo thế nào
Một **BeanPostProcessor** (auto-proxy creator) bọc bean bằng **proxy** ở bước `postProcessAfterInitialization`. Chỉ lời gọi đi qua proxy mới chạy advice.

```mermaid
flowchart TD
  A["BFPP sửa BeanDefinition"] --> B["Tạo instance + inject"]
  B --> C["BPP before, @PostConstruct"]
  C --> D["BPP after: tạo proxy"]
  D --> E["Caller gọi proxy"]
  E --> F["Chuỗi advice"]
  F --> G["Object thật"]
```

### Thứ tự advice
Trong một aspect, `@After` giống `finally`: luôn chạy. Giữa các aspect, **`@Order` nhỏ hơn** bọc ngoài cùng: vào trước, ra sau.

- `@Around` trước → `@Before` → method
- → `@AfterReturning` hoặc `@AfterThrowing`
- → `@After` → `@Around` sau
- Chọn advice yếu nhất đủ dùng, `@Around` dễ quên `proceed()`

### Proxy không chặn được gì
Boot mặc định dùng **CGLIB** (lớp con lúc chạy); JDK proxy chỉ có kiểu interface. Gọi `this.method()` không qua proxy: đó là **self-invocation**.

| Không chặn | Vì sao |
| --- | --- |
| `this.audit()` | Không đi qua proxy |
| `private`, `final`, `static` | CGLIB không override được |
| Constructor, field | Spring AOP chỉ có join point method |

### BFPP, BPP và AspectJ
**BFPP** sửa định nghĩa bean trước khi tạo; **BPP** sửa hoặc thay instance sau khi tạo. AspectJ gắn vào bytecode nên chặn cả lời gọi nội bộ.

| | Làm việc với | Ví dụ |
| --- | --- | --- |
| BFPP | `BeanDefinition` | thay `${...}` |
| BPP | Instance | `@Autowired`, tạo proxy AOP |
| AspectJ | Bytecode | method private, constructor |

### Ghi nhớ
- Không có BPP thì không có AOP.
- `@Order` nhỏ là búp bê ngoài cùng.
- Retry phải bọc ngoài `@Transactional`: mỗi lần thử một transaction.
- `@Around` luôn `return pjp.proceed()`.
### Điểm phỏng vấn
- Aspect "không chạy", kiểm gì? → Self-invocation, method private/final, bean không phải proxy.
- JDK proxy và CGLIB? → Interface so với lớp con; Boot mặc định CGLIB.
- BPP và BFPP? → BPP sửa instance, BFPP sửa định nghĩa bean.
### Lỗi thường gặp
- Inject service vào BPP: service tạo quá sớm, mất mọi aspect, chỉ có WARN.
- Retry nằm trong transaction: lần thử lại chạy trên transaction đã hỏng.
- Pointcut `execution(* *(..))` khớp cả bean framework, khởi động chậm.
::::

## 1. Cross-cutting concern và từ vựng của AOP

**Ý chính:** việc không thuộc nghiệp vụ mà lặp ở nhiều method được gom vào một aspect; pointcut chọn "ở đâu", advice là "chạy gì".

| Thuật ngữ | Nghĩa (trong Spring AOP) |
| --- | --- |
| Aspect | Class `@Aspect` gom pointcut + advice, là một bean |
| Join point | Spring AOP chỉ có **một loại**: thực thi method trên bean |
| Pointcut | Biểu thức chọn join point, ví dụ `execution(* com.shop.order..*(..))` |
| Advice | `@Before`, `@After`, `@AfterReturning`, `@AfterThrowing`, `@Around` |
| Target / Proxy | Object thật / object Spring đưa vào context thay nó |
| Weaving | Gắn aspect: Spring AOP lúc chạy bằng proxy, AspectJ vào bytecode |

```java
@Aspect
@Component
public class TimingAspect {
    @Around("@annotation(com.shop.Timed)")          // pointcut: method có @Timed
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        long t0 = System.nanoTime();
        try {
            return pjp.proceed();                    // gọi advice kế tiếp hoặc method thật
        } finally {
            log.info("{} took {} µs", pjp.getSignature().toShortString(),
                     (System.nanoTime() - t0) / 1_000);
        }
    }
}
```

Boot tự bật `@EnableAspectJAutoProxy` khi có `spring-boot-starter-aop` (Boot 4: `spring-boot-starter-aspectj`).

:::pitfall[`@Around` quên `return pjp.proceed()`]{level=mid}
Không gọi `proceed()` thì method thật không chạy; gọi mà không `return` thì người gọi nhận `null`. Kiểu trả nguyên thuỷ (`long`, `boolean`) còn ném `AopInvocationException: Null return value from advice does not match primitive return type`.
:::

::::deep[Vì sao cần AOP và cách viết `@Around` an toàn]
- Không có AOP, mỗi method service tự mở transaction, tự log, tự đo giờ: sửa một quy tắc log là sửa trăm chỗ.
- `@Around`: khai báo kiểu trả `Object`, luôn `return pjp.proceed()`, chỉ bắt exception khi thật sự muốn đổi kết quả.
::::

## 2. Pointcut: chọn method nào

**Ý chính:** pointcut là bộ lọc: `execution(...)` theo chữ ký, `@annotation(...)` theo annotation, `within`/`bean` theo class hay tên bean; ghép bằng `&&`, `||`, `!`.

| Biểu thức | Khớp với |
| --- | --- |
| `execution(* com.shop..*Service.*(..))` | Class tên đuôi `Service` trong `com.shop` và package con (`..`) |
| `@annotation(com.shop.Timed)` | Method có `@Timed` |
| `@within(org.springframework.stereotype.Service)` | Mọi method của class có `@Service` |
| `bean(*Controller)` | Bean tên đuôi `Controller` (chỉ Spring AOP có) |

Giữ pointcut hẹp: `execution(* *(..))` khớp cả bean framework, khởi động chậm và dễ lỗi lạ.

::::deep[Thêm biểu thức, cú pháp `execution` và chi phí khớp]
| Biểu thức | Khớp với |
| --- | --- |
| `execution(public * com.shop.order.OrderService.*(..))` | Mọi method public của `OrderService` |
| `within(com.shop.payment..*)` | Mọi method của class trong package `payment` |
| `args(id, ..) && execution(* find*(..))` | Method `find*` và gắn tham số đầu vào biến `id` |

- Đặt tên pointcut để dùng lại: `@Pointcut("within(com.shop..service..*)") void serviceLayer() {}` rồi `@Before("serviceLayer() && @annotation(audited)")`.
- Gắn annotation vào tham số advice để đọc giá trị: `@Around("@annotation(timed)") Object x(ProceedingJoinPoint p, Timed timed)`.

Dạng đầy đủ: `execution(modifiers? return-type declaring-type? method-name(params) throws?)`.

- `*` một phần tên bất kỳ; `..` trong package là "package này và con"; `(..)` là mọi tham số, `(*)` đúng một tham số, `(String, ..)` tham số đầu là `String`.
- Kiểu trả về và tên method là bắt buộc; còn lại tuỳ chọn.

Chi phí: Spring khớp pointcut **lúc tạo bean** và cache theo method, nên lúc chạy gần như không tốn thêm. Cái tốn là số bean bị proxy và số advice trên chuỗi. `@annotation`/`within` lọc nhanh hơn `execution` wildcard vì loại được class sớm.
::::

## 3. Năm loại advice và thứ tự chạy

**Ý chính:** `@After` giống `finally`, luôn chạy; chọn advice **yếu nhất đủ dùng**.

| Advice | Chạy khi | Đổi được kết quả? |
| --- | --- | --- |
| `@Before` | Trước method | Không, chỉ chặn bằng exception |
| `@AfterReturning` | Trả về bình thường | Không, đọc được `returning` |
| `@AfterThrowing` | Method ném exception | Không nuốt được, ném exception khác được |
| `@After` | Luôn chạy | Không |
| `@Around` | Bọc toàn bộ | Có: gọi hay không, đổi tham số, kết quả |

Chạy thật trên Spring 7.0.10 (một aspect có đủ `@Around`, `@Before`, `@AfterReturning`, `@After`):

```text
  [2] timing around: before
  [2] timing before
  [2] timing afterReturning: placed, then audited
  [2] timing after (finally)
  [2] timing around: after
```

:::til[Từ Spring 5.2.7, `@After` chạy sau `@AfterReturning` trong cùng aspect]{level=mid}
Trước 5.2.7, `@After` có thể chạy trước `@AfterReturning`; Spring đổi cho khớp AspectJ. Bài viết cũ có thể in thứ tự khác.
:::

::::deep[Mỗi loại advice dùng cho việc gì]
- `@Before`: kiểm quyền, validate tham số. `@AfterReturning`: audit kết quả, metric thành công. `@AfterThrowing`: đổi exception kỹ thuật sang nghiệp vụ, log lỗi. `@After`: dọn dẹp, trả tài nguyên. `@Around`: transaction, retry, cache, đo thời gian.
- Cần đọc kết quả thì dùng `@AfterReturning`, đừng dùng `@Around` chỉ để log: `@Around` làm được nhiều nhất nhưng dễ quên `proceed()` hay nuốt exception.
- Từ 5.2.7, `@After` luôn chạy sau `@AfterReturning`/`@AfterThrowing` của cùng aspect, ngược với trực giác cũ nhưng khớp "finally chạy cuối".
::::

## 4. Nhiều aspect cùng khớp: `@Order` và aspect của framework

**Ý chính:** `@Order` (hoặc `Ordered`) **nhỏ hơn** vào trước, ra sau, tức bọc ngoài cùng; không đặt thì thứ tự không xác định.

`SecurityAspect` (`@Order(1)`) và `TimingAspect` (`@Order(2)`) trên cùng method:

```text
  [1] security around: before placeOrder
  [2] timing around: before
  ...method...
  [2] timing around: after
  [1] security around: after
```

| Aspect | Nên ở đâu |
| --- | --- |
| `@Transactional`, `@Cacheable` | Mặc định `Ordered.LOWEST_PRECEDENCE`: trong cùng; đổi bằng `@EnableTransactionManagement(order = ...)` |
| Retry | **Ngoài** transaction: mỗi lần thử một transaction mới |
| Kiểm quyền | Ngoài cùng: request bị từ chối không mở transaction, không chạm cache |

:::pitfall[Aspect retry nằm trong `@Transactional` nên lần thử lại vô ích]{level=senior}
Retry tự viết không có `@Order` thì cùng thứ tự thấp nhất với `@Transactional`, thứ tự không xác định. Nằm trong thì lần thử sau chạy trên transaction đã hỏng, commit ném `UnexpectedRollbackException`. Sửa: `@Order(Ordered.HIGHEST_PRECEDENCE)` cho retry, kiểm bằng test lỗi giả ở lần gọi đầu.
:::

::::deep[Vì sao transaction đã hỏng khi retry nằm trong]
- Giống búp bê lồng nhau: số `@Order` nhỏ là con ngoài cùng.
- Aspect `@Retryable` tự viết, method service có `@Transactional`: exception đầu (ví dụ deadlock) thường đã làm hỏng transaction. Database tự rollback khi chọn nạn nhân deadlock, và proxy của repository (cũng `@Transactional`) đánh dấu rollback-only.
- Lần thử thứ hai chạy trong transaction đã bị đánh dấu rollback. Có thể đặt một số `@Order` nhỏ bất kỳ thay vì `HIGHEST_PRECEDENCE`.
::::

## 5. Proxy: JDK hay CGLIB, và những gì proxy không chặn được

**Ý chính:** JDK dynamic proxy implement cùng interface, CGLIB tạo lớp con lúc chạy; Boot mặc định CGLIB cho mọi bean (`spring.aop.proxy-target-class=true`).

Chạy với `@EnableAspectJAutoProxy(proxyTargetClass = false)` (mặc định của Spring Framework thuần):

```text
PaymentService -> $Proxy23 jdk=true
OrderService   -> OrderService$$SpringCGLIB$$0 cglib=true
```

| Bẫy | Hệ quả |
| --- | --- |
| JDK proxy, inject theo `PaymentServiceImpl` | `BeanNotOfRequiredTypeException`; vì vậy Boot chọn CGLIB |
| Method `final`/`private`/`static`, class `final` | CGLIB không override được; Kotlin cần plugin `kotlin-spring` (all-open) |
| `bean.getClass() == OrderService.class` | Luôn sai; dùng `AopUtils.getTargetClass(bean)` |

**Self-invocation**: `placeOrder()` gọi `audit()` qua `this` nên chỉ có một vòng advice cho `placeOrder`, `audit` không có dù có `@Timed`; gọi `order.audit()` từ ngoài mới có. Đây là bản chất của proxy.

:::tradeoff[Sửa self-invocation: tách bean, tự inject chính mình hay AspectJ]{level=senior}
| Cách | Đánh đổi |
| --- | --- |
| **Tách method sang bean khác** | Sạch nhất, test dễ; thêm một class |
| **Tự inject** `@Lazy OrderService self` hoặc `ObjectProvider<OrderService>`, gọi `self.audit()` | Nhanh, nhưng che thiết kế, dễ bị xoá nhầm |
| **`AopContext.currentProxy()`** + `@EnableAspectJAutoProxy(exposeProxy = true)` | Code nghiệp vụ phải biết AOP: tránh |
| **AspectJ weaving** (`@EnableTransactionManagement(mode = AdviceMode.ASPECTJ)` + load-time weaving) | Chặn cả lời gọi nội bộ, method private; cần agent/plugin, khó debug |
:::

::::deep[So sánh JDK/CGLIB chi tiết]
Bảng so sánh chi tiết JDK/CGLIB đã có ở [IoC và Dependency Injection](/posts/ioc-va-dependency-injection) (mục 8). AspectJ weaving chỉ đáng khi có nhiều ca self-invocation thật.
::::

## 6. Spring AOP và AspectJ

**Ý chính:** Spring AOP mượn cú pháp pointcut của AspectJ nhưng gắn lúc chạy, chỉ cho bean và method; AspectJ gắn vào bytecode, chặn gần như mọi thứ.

| | Spring AOP | AspectJ |
| --- | --- | --- |
| Gắn aspect | Lúc chạy, bằng proxy | Lúc compile, sau compile, hoặc lúc nạp class (agent) |
| Join point | Method public/protected qua proxy | Method (cả private), constructor, field, static init |
| Self-invocation | Không chặn | Chặn |
| Độ phức tạp | Không cần gì thêm | Cần `ajc` hoặc `-javaagent` |

::::deep[AspectJ: phạm vi, hiệu năng và `aspectjweaver`]
- AspectJ áp cho mọi class, kể cả object `new` tự tạo; Spring AOP chỉ cho bean Spring.
- Hiệu năng: Spring AOP thêm một tầng gọi qua proxy và chuỗi interceptor; AspectJ gần như gọi thẳng. AspectJ làm IDE/debug khó hơn.
- Với ứng dụng nghiệp vụ, Spring AOP đủ cho hầu hết nhu cầu.
- `@Aspect` là annotation của AspectJ; Spring cần `aspectjweaver` chỉ để **đọc** cú pháp pointcut, không phải để weaving.
::::

## 7. BeanPostProcessor và BeanFactoryPostProcessor

**Ý chính:** `BeanFactoryPostProcessor` (BFPP) chạy một lần trước khi tạo bean, sửa `BeanDefinition`; `BeanPostProcessor` (BPP) chạy cho **từng** bean sau khi tạo và có thể trả về object khác (proxy).

Thứ tự vòng đời thật trên Spring 7.0.10 (một BFPP, một BPP tự viết, bean có đủ callback):

```text
0 BFPP: 15 definitions, no bean instance of ours yet
1 constructor
2 inject setter
3 BeanNameAware: lifecycleBean
4 BPP before (lifecycleBean)
5 @PostConstruct
6 afterPropertiesSet
7 init-method
8 BPP after (lifecycleBean)
...
D1 @PreDestroy
D2 DisposableBean.destroy
D3 destroy-method
```

| | BeanFactoryPostProcessor | BeanPostProcessor |
| --- | --- | --- |
| Làm việc với | `BeanDefinition` | Instance |
| Ví dụ | `ConfigurationClassPostProcessor`, `PropertySourcesPlaceholderConfigurer` (thay `${...}`) | `AutowiredAnnotationBeanPostProcessor`, `CommonAnnotationBeanPostProcessor`, auto-proxy creator |
| Khai báo `@Bean` | Phải là method `static` | Nên là method `static` |

:::pitfall[Bean bị inject vào BeanPostProcessor mất aspect mà không báo lỗi]{level=senior}
BPP được tạo **trước** bean thường. BPP (nhất là `PriorityOrdered`) inject một service thì service bị tạo trước bộ tạo proxy AOP và không bao giờ được bọc: `@Transactional`, `@Async`, aspect đều im lặng không chạy. Dấu hiệu duy nhất: `Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)`. Sửa: BPP khai báo `@Bean static`, không inject bean nghiệp vụ; cần thì dùng `ObjectProvider<T>`.
:::

::::deep[Chi tiết vòng đời và code lab: BFPP, BPP và hai aspect trên Spring 7.0.10]
- BFPP chạy sau khi nạp mọi định nghĩa; BPP chạy quanh bước khởi tạo của từng bean.
- `ConfigurationClassPostProcessor` xử lý `@Configuration`, `@ComponentScan`, `@Bean`. `AutowiredAnnotationBeanPostProcessor` xử lý `@Autowired`, `@Value`; `CommonAnnotationBeanPostProcessor` xử lý `@PostConstruct`, `@Resource`; thêm `ConfigurationPropertiesBindingPostProcessor`.
- `@Autowired` field/setter được inject ở bước populate (`postProcessProperties` của `AutowiredAnnotationBeanPostProcessor`), **trước** mọi init callback.
- `@PostConstruct` chạy bên trong `postProcessBeforeInitialization` của `CommonAnnotationBeanPostProcessor`. Post-processor này được đăng ký lại ở cuối danh sách, nên BPP của bạn thấy bean **trước** khi `@PostConstruct` chạy (dòng 4 trước dòng 5).
- Thứ tự init: `@PostConstruct` → `afterPropertiesSet()` → `init-method`. Destroy: `@PreDestroy` → `destroy()` → `destroy-method`. Prototype bean không có destroy callback.
- Nhiều BPP: nhóm `PriorityOrdered` trước, rồi `Ordered`, rồi phần còn lại.

Code lab chạy bằng JDK 21 với các jar `spring-context`, `spring-aop`, `spring-beans`, `spring-core`, `spring-expression` 7.0.10, `aspectjweaver` 1.9.25.1, `jakarta.annotation-api` 3.0.0 trên classpath (không cần Spring Boot).

```java
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Timed {}

interface PaymentService { String pay(long amount); }
@Component class PaymentServiceImpl implements PaymentService {
  @Timed public String pay(long amount) { return "paid " + amount; }
}
@Component class OrderService {
  @Timed public String placeOrder() { return "placed, then " + audit(); } // this.audit()
  @Timed public String audit() { return "audited"; }
}

@Aspect @Component @Order(1) class SecurityAspect {
  @Around("@annotation(lab.Timed)")
  public Object around(ProceedingJoinPoint pjp) throws Throwable {
    System.out.println("  [1] security around: before " + pjp.getSignature().getName());
    Object r = pjp.proceed();
    System.out.println("  [1] security around: after");
    return r;
  }
}
@Aspect @Component @Order(2) class TimingAspect {
  @Around("@annotation(lab.Timed)")
  public Object around(ProceedingJoinPoint pjp) throws Throwable {
    System.out.println("  [2] timing around: before");
    try { return pjp.proceed(); } finally { System.out.println("  [2] timing around: after"); }
  }
  @Before("@annotation(lab.Timed)") public void before() { System.out.println("  [2] timing before"); }
  @After("@annotation(lab.Timed)") public void after() { System.out.println("  [2] timing after (finally)"); }
  @AfterReturning(pointcut = "@annotation(lab.Timed)", returning = "r")
  public void ret(Object r) { System.out.println("  [2] timing afterReturning: " + r); }
}

class TracingBpp implements BeanPostProcessor {
  public Object postProcessBeforeInitialization(Object b, String n) {
    if (b instanceof LifecycleBean) System.out.println("4 BPP before (" + n + ")");
    return b;
  }
  public Object postProcessAfterInitialization(Object b, String n) {
    if (b instanceof LifecycleBean) System.out.println("8 BPP after (" + n + ")");
    return b;
  }
}
class CountingBfpp implements BeanFactoryPostProcessor {
  public void postProcessBeanFactory(ConfigurableListableBeanFactory bf) {
    System.out.println("0 BFPP: " + bf.getBeanDefinitionCount() + " definitions, no bean instance of ours yet");
  }
}

@Configuration @ComponentScan("lab") @EnableAspectJAutoProxy(proxyTargetClass = false)
class AppConfig {
  @Bean static CountingBfpp countingBfpp() { return new CountingBfpp(); }
  @Bean static TracingBpp tracingBpp() { return new TracingBpp(); }
  @Bean(initMethod = "initMethod", destroyMethod = "destroyMethod")
  LifecycleBean lifecycleBean() { return new LifecycleBean(); }
}
```

`LifecycleBean` in một dòng ở constructor, setter `@Autowired`, `setBeanName`, `@PostConstruct`, `afterPropertiesSet`, `initMethod`, `@PreDestroy`, `destroy`, `destroyMethod`. `main` tạo `AnnotationConfigApplicationContext`, in kiểu của hai bean, gọi `order.placeOrder()` rồi `order.audit()`, cuối cùng `close()`. Kết quả gọi `placeOrder()`:

```text
  [1] security around: before placeOrder
  [2] timing around: before
  [2] timing before
  [2] timing afterReturning: placed, then audited
  [2] timing after (finally)
  [2] timing around: after
  [1] security around: after
result: placed, then audited
```

Chỉ một vòng advice: `audit()` gọi qua `this` không đi qua proxy.
::::

## 8. Khi nào tự viết BPP, khi nào viết aspect

**Ý chính:** aspect chen logic quanh **lời gọi method**; BPP xử lý **bean lúc khởi tạo**. Phần lớn ứng dụng nghiệp vụ không cần BPP.

| Nhu cầu | Chọn |
| --- | --- |
| Log, đo giờ, audit, retry quanh method | Aspect `@Around`/`@AfterReturning` |
| Khởi tạo cho **một** bean | `@PostConstruct` hoặc `ApplicationRunner` |
| Mọi bean có `@KafkaHandler` tự viết phải được đăng ký vào một registry | BPP (`postProcessAfterInitialization`) |
| Sửa định nghĩa bean trước khi tạo (placeholder, đổi class) | BFPP |
| Đăng ký thêm bean theo quét riêng | `BeanDefinitionRegistryPostProcessor` hoặc `ImportBeanDefinitionRegistrar` |

::::deep[Design pattern Spring dùng quanh cơ chế này]
- BPP còn dùng để đọc annotation riêng hoặc bọc proxy theo kiểu riêng.
- Proxy (AOP), Template Method (`JdbcTemplate`, `TransactionTemplate`), Factory (`BeanFactory`, `FactoryBean`), Singleton (scope mặc định), Front Controller (`DispatcherServlet`), Adapter (`HandlerAdapter`), Observer (`ApplicationEvent`).
::::

## Bài tập

### Bài 1: Đoán output

Có `SecurityAspect` `@Order(1)` chỉ có `@Around`, và `TimingAspect` `@Order(2)` có `@Around`, `@Before`, `@AfterReturning`, `@After` như phần lab. `OrderService.placeOrder()` có `@Timed` và gọi `this.audit()` (cũng `@Timed`). Viết ra thứ tự các dòng in khi gọi `orderService.placeOrder()` từ một bean khác. Nếu đổi `@Order` của hai aspect cho nhau thì sao?

::::deep[Lời giải Bài 1]
Thứ tự đúng (đã chạy trên Spring 7.0.10):

```text
[1] security around: before placeOrder
[2] timing around: before
[2] timing before
[2] timing afterReturning: placed, then audited
[2] timing after (finally)
[2] timing around: after
[1] security around: after
```

- Aspect `@Order(1)` bọc ngoài: vào trước, ra sau.
- Trong `TimingAspect`: around (trước) → before → method → afterReturning → after → around (sau).
- `audit()` không có dòng nào riêng vì gọi qua `this`.

Đổi `@Order` cho nhau: toàn bộ khối `[2]` (năm dòng) nằm ngoài, khối `[1]` (hai dòng) nằm trong, sát method. Thứ tự bên trong mỗi aspect không đổi.
::::

### Bài 2: Vì sao aspect không chạy

Một team có `TenantBeanPostProcessor implements BeanPostProcessor, PriorityOrdered`, constructor nhận `AuditService` để ghi log mỗi khi có bean tenant được tạo. `AuditService.record()` có `@Audited` và một aspect `@Around("@annotation(Audited)")`. Gọi `record()` thì aspect không chạy, không có exception. Giải thích và sửa.

::::deep[Lời giải Bài 2]
Thí nghiệm tái hiện (Spring 7.0.10):

```java
class EagerBpp implements BeanPostProcessor, PriorityOrdered {
  public int getOrder() { return 0; }
  final AuditService audit;
  EagerBpp(AuditService audit) { this.audit = audit; }
}
@Configuration @ComponentScan("lab2") @EnableAspectJAutoProxy
class Cfg { @Bean static EagerBpp eagerBpp(AuditService a) { return new EagerBpp(a); } }
```

```text
WARNING: Bean 'auditService' of type [lab2.AuditService] is not eligible for getting processed
by all BeanPostProcessors (for example: not eligible for auto-proxying). Is this bean getting
eagerly injected/applied to a currently created BeanPostProcessor [eagerBpp]? ...
AuditService is proxy? false
    record x
```

Giải thích: Spring tạo các BPP `PriorityOrdered` đầu tiên. Để tạo `EagerBpp` nó phải tạo `AuditService` ngay lúc đó, khi bộ tạo proxy AOP (một BPP `Ordered`) chưa được đăng ký. `AuditService` vào context dưới dạng object thật và không bao giờ được bọc.

Khi bỏ `PriorityOrdered` (BPP thường), cùng code vẫn in WARN nhưng `AuditService` lại **có** proxy, vì bộ tạo proxy đã đăng ký trước nhóm BPP thường. Tức là lỗi phụ thuộc thứ tự, rất khó đoán; đừng dựa vào nó.

Sửa:
1. Không inject bean nghiệp vụ vào BPP. Nếu cần, nhận `ObjectProvider<AuditService>` và gọi `getObject()` lúc xử lý bean.
2. Khai báo BPP bằng `@Bean static`.
3. Thêm vào checklist khởi động: grep log tìm `not eligible for getting processed by all BeanPostProcessors`.
::::


## Ghi nhớ

- [ ] Proxy AOP do BPP tạo ở `postProcessAfterInitialization`; `this.method()` không qua aspect.
- [ ] Một aspect: `@Around` → `@Before` → method → `@AfterReturning` → `@After`.
- [ ] `@Order` nhỏ bọc ngoài cùng: vào trước, ra sau.
- [ ] Retry đặt ngoài `@Transactional`, kiểm bằng test lỗi giả.
- [ ] BFPP sửa định nghĩa bean, BPP sửa instance.
- [ ] Thấy WARN "not eligible for auto-proxying": đừng inject bean nghiệp vụ vào BPP.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cross-cutting concern | /krɔːs ˈkʌt.ɪŋ kənˈsɝːn/ | việc cắt ngang nhiều module | "Logging and transactions are cross-cutting concerns, so they live in aspects." |
| aspect | /ˈæs.pekt/ | module AOP | "The timing aspect wraps every method annotated with @Timed." |
| pointcut | /ˈpɔɪnt.kʌt/ | biểu thức chọn điểm áp | "The pointcut matches public methods in the service package." |
| advice | /ədˈvaɪs/ | code chạy tại điểm áp | "Around advice decides whether the method runs at all." |
| join point | /dʒɔɪn pɔɪnt/ | điểm có thể chen vào | "In Spring AOP the only join point is method execution." |
| weaving | /ˈwiː.vɪŋ/ | gắn aspect vào code | "AspectJ weaves at load time, Spring AOP uses runtime proxies." |
| precedence | /ˈpres.ə.dəns/ | độ ưu tiên | "The aspect with higher precedence runs first on the way in." |
| self-invocation | /self ˌɪn.vəˈkeɪ.ʃən/ | tự gọi method trong cùng object | "Self-invocation bypasses the proxy, so the advice never runs." |
| post-processor | /poʊst ˈprɑː.ses.ɚ/ | bộ xử lý sau | "The auto-proxy creator is a bean post-processor." |
| eagerly | /ˈiː.ɡɚ.li/ | sớm, ngay lập tức | "That service was created eagerly for a post-processor and lost its proxy." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
