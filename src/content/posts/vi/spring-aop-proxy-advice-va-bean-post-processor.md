---
title: "Spring AOP và BeanPostProcessor: proxy, pointcut và thứ tự advice"
description: "Hai method cùng gắn @Timed mà một cái không bao giờ được đo. Từ đó đi vào cái proxy của Spring: ai tạo ra nó, lời gọi nào đi qua nó, hai aspect thì cái nào bọc ngoài, và vì sao một service có thể mất hết aspect chỉ với một dòng WARN."
date: 2026-11-19
area: spring
level: mid
access: pro_only
kind: concept
series: backend-fundamentals
tags: [spring-aop, proxy, bean-post-processor, aspectj, pointcut]
---

:::summary
`@Transactional`, `@Async` hay aspect tự viết đều chạy nhờ một object đứng trước bean của bạn, gọi là proxy. Aspect "không chạy" thường vì lời gọi không đi qua proxy, hoặc bean được tạo quá sớm nên không có proxy. Khi có nhiều aspect, `@Order` nhỏ hơn thì bọc ngoài, và retry phải nằm ngoài transaction.
:::

::::sheet
### Aspect, pointcut và advice trong Spring AOP
Aspect gom việc lặp lại ở nhiều method, như log hay transaction, vào một chỗ. **Pointcut** chọn những method được áp dụng, còn **advice** là đoạn code chạy ở đó.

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

### BeanPostProcessor tạo proxy cho bean
Một `BeanPostProcessor` tên là auto-proxy creator bọc bean bằng **proxy** ở bước `postProcessAfterInitialization`. Chỉ lời gọi đi qua proxy mới chạy advice.

```mermaid
flowchart TD
  A["BFPP sửa BeanDefinition"] --> B["Tạo instance + inject"]
  B --> C["BPP before, @PostConstruct"]
  C --> D["BPP after: tạo proxy"]
  D --> E["Caller gọi proxy"]
  E --> F["Chuỗi advice"]
  F --> G["Object thật"]
```

### Thứ tự chạy advice và `@Order`
Trong một aspect, `@After` luôn chạy, giống như `finally`. Khi có nhiều aspect, `@Order` nhỏ hơn thì bọc bên ngoài, vào trước và ra sau.

- `@Around` trước → `@Before` → method
- → `@AfterReturning` hoặc `@AfterThrowing`
- → `@After` → `@Around` sau
- Chỉ dùng `@Around` khi cần, vì dễ quên `proceed()`

### Self-invocation và method proxy không chặn được
Lời gọi `this.method()` không đi qua proxy và được gọi là **self-invocation**. Proxy CGLIB cũng không chặn được method nó không ghi đè được.

| Không chặn | Vì sao |
| --- | --- |
| `this.audit()` | Không đi qua proxy |
| `private`, `final`, `static` | CGLIB không override được |
| Constructor, field | Spring AOP chỉ có join point method |

### So sánh BeanFactoryPostProcessor, BeanPostProcessor, AspectJ
`BeanFactoryPostProcessor` (BFPP) sửa định nghĩa bean trước khi tạo, còn `BeanPostProcessor` (BPP) sửa hoặc thay object đã tạo. AspectJ sửa bytecode nên chặn cả lời gọi nội bộ.

| | Làm việc với | Ví dụ |
| --- | --- | --- |
| BFPP | `BeanDefinition` | thay `${...}` |
| BPP | Instance | `@Autowired`, tạo proxy AOP |
| AspectJ | Bytecode | method private, constructor |

### Ghi nhớ
- Proxy AOP do một BPP tạo ra.
- Aspect có `@Order` nhỏ hơn nằm bên ngoài.
- Retry phải bọc ngoài `@Transactional` để mỗi lần thử có transaction mới, như `@Retryable` của Spring 7.
- Trong `@Around`, luôn viết `return pjp.proceed()`.
### Điểm phỏng vấn
- Aspect không chạy thì kiểm gì? → Self-invocation, method `private` hoặc `final`, bean không có proxy.
- JDK proxy khác CGLIB thế nào? → JDK proxy dựa trên interface, CGLIB sinh lớp con và là mặc định của Boot.
- BPP khác BFPP thế nào? → BPP sửa object đã tạo, BFPP sửa định nghĩa bean.
### Lỗi thường gặp
- Inject service vào BPP làm service bị tạo quá sớm và không có proxy.
- Đặt retry trong transaction nên lần thử lại dùng transaction đã hỏng.
- Pointcut `execution(* *(..))` khớp cả bean của framework, làm app khởi động chậm.
::::

`OrderService` có hai method gắn `@Timed` là `placeOrder()` và `audit()`, và dòng cuối của `placeOrder()` gọi `this.audit()`. Chạy cả ngày, dashboard có đủ số đo của `placeOrder`, còn `audit` đứng ở 0 lần mà log không có lỗi nào. Đằng sau `@Timed` là đoạn code này:

```java
@Aspect @Component @Order(2)
public class TimingAspect {
    @Around("@annotation(com.shop.Timed)")
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        long t0 = System.nanoTime();
        try {
            return pjp.proceed();               // quên return: người gọi nhận null
        } finally {
            log.info("{} {}µs", pjp.getSignature().getName(), (System.nanoTime() - t0) / 1000);
        }
    }
}
// order.placeOrder() -> "placeOrder 812µs"
// this.audit() bên trong -> không có dòng nào
```

Cả class là một aspect: việc lặp ở nhiều nơi được gom về một chỗ. Biểu thức trong `@Around` chọn method được áp dụng (pointcut), phần thân là việc cần làm (advice). Aspect này viết đúng, lỗi nằm ở chỗ `audit` được gọi từ đâu.

## Proxy bỏ qua lời gọi `this`, method private và final

**Advice chỉ chạy khi lời gọi đi qua proxy. Gọi `this.audit()` đi thẳng vào object thật nên bỏ qua advice.**

Proxy là object Spring tạo lúc khởi động, đứng trước object thật và được đưa cho mọi bean cần `OrderService`:

```mermaid
flowchart LR
  C["Bean khác gọi"] --> P["Proxy: chạy advice"]
  P --> T["Object thật"]
  T -- "this.audit()" --> T
  BPP["BPP after-init"] -. "tạo" .-> P
```

| Trường hợp | Chuyện xảy ra |
| --- | --- |
| Gọi `this` (self-invocation) | Advice không chạy, `@Transactional`, `@Async`, `@Cacheable` cũng vậy |
| Method `private`, `static`, `final` | Proxy mặc định là lớp con (CGLIB), không ghi đè được nên bỏ qua. `final` còn chạy trên proxy có field `null`, hay gây `NullPointerException` |

| Cách sửa self-invocation | Đánh đổi |
| --- | --- |
| Chuyển `audit` sang bean khác | Nên chọn |
| Inject chính mình bằng `@Lazy` | Chạy được, nhưng khó hiểu với người đọc sau |
| AspectJ gắn vào bytecode | Bắt cả lời gọi nội bộ, thêm một bước lúc build hoặc khởi động, ứng dụng nghiệp vụ ít khi cần |

## Thứ tự chạy của nhiều aspect với `@Order`

**Số `@Order` nhỏ hơn thì vào trước và ra sau. Aspect nào cần thứ tự đúng thì phải ghi rõ.**

| Aspect | Đặt ở đâu | Vì sao |
| --- | --- | --- |
| Kiểm quyền | `@Order(1)`, ngoài cùng | Request bị từ chối không mở transaction, không bị tính vào số đo |
| Đo giờ | `@Order(2)` | |
| `@Transactional` | Mặc định thấp nhất, sát method | Aspect quên `@Order` cũng ở mức này, và Spring không hứa cái nào bọc cái nào |

Retry đặt sai chỗ sẽ gây lỗi: nằm trong transaction thì lần thử thứ hai chạy trên transaction đã bị đánh dấu phải rollback.

Từ Spring 7, bật `@EnableResilientMethods` rồi gắn `@Retryable` lên method `@Transactional` là đủ. Khi chạy thử, transaction đầu rollback xong, transaction mới mở ra rồi mới tới lần thử hai.

## BeanPostProcessor làm bean bị tạo sớm và không có proxy

**Bean nghiệp vụ nằm trong constructor của một `BeanPostProcessor` bị tạo quá sớm, nên có thể không bao giờ có proxy.**

`BeanPostProcessor` (BPP) xem từng bean vừa dựng xong và có thể trả về object khác, proxy cũng được tạo ở đây. Spring tạo các BPP trước bean thường. BPP nhận `AuditService` qua constructor thì bean này bị tạo lúc bộ tạo proxy có thể chưa sẵn sàng.

Từ đó `@Transactional` trên nó không mở transaction, `@Async` chạy đồng bộ. Dấu hiệu duy nhất là một dòng WARN lúc khởi động:

```text
Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)
```

- Khai báo BPP bằng `@Bean static`, đừng đưa bean nghiệp vụ vào constructor. Buộc phải dùng thì nhận `ObjectProvider<AuditService>` rồi lấy ra lúc xử lý bean.
- Chỉ khởi tạo cho một bean thì `@PostConstruct` là đủ.
- Viết test cho mỗi aspect: gọi từ bean khác, đếm số lần advice chạy, kiểm `AopUtils.isAopProxy(bean)` là `true`.
- Giữ pointcut hẹp. `execution(* *(..))` khớp cả bean của framework, làm app khởi động chậm.

## Bài tập

### Bài 1: Đoán thứ tự advice của hai aspect

`SecurityAspect` `@Order(1)` chỉ có `@Around`. `TimingAspect` `@Order(2)` có `@Around`, `@Before`, `@AfterReturning`, `@After`. Một bean khác gọi `orderService.placeOrder()`, bên trong gọi `this.audit()`. Viết ra thứ tự các dòng in trước khi chạy. Đổi hai số `@Order` cho nhau thì khác gì?

::::deep[Lời giải Bài 1]
```text
[1] security around: before
[2] timing around: before
[2] timing before
[2] timing afterReturning
[2] timing after (finally)
[2] timing around: after
[1] security around: after
```

`audit()` không in gì vì được gọi qua `this`. Đổi `@Order` thì khối `[2]` ra ngoài, khối `[1]` vào sát method. Thứ tự bên trong từng aspect giữ nguyên.
::::

### Bài 2: Aspect retry thiếu `@Order` gây `UnexpectedRollbackException`

AI thêm một aspect retry tự viết, không có `@Order`, cho một method `@Transactional` hay gặp deadlock. Log vẫn đầy `UnexpectedRollbackException`. Giải thích và sửa.

::::deep[Lời giải Bài 2]
Aspect retry không có `@Order` nên có cùng độ ưu tiên với `@Transactional`, và Spring không bảo đảm cái nào bọc ngoài. Ở đây nó nằm bên trong: lần thử hai vẫn dùng transaction cũ, đã bị đánh dấu chỉ được rollback, nên tới lúc commit thì ném `UnexpectedRollbackException`.

Sửa bằng `@Order(Ordered.HIGHEST_PRECEDENCE)` cho aspect retry, hoặc bỏ nó đi và dùng `@Retryable` của Spring 7. Test: cho repository ném lỗi deadlock ở lần gọi đầu, lần hai thành công, rồi kiểm dữ liệu đã được lưu.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cross-cutting concern | /krɔːs ˈkʌt.ɪŋ kənˈsɝːn/ | việc cắt ngang nhiều module | "Logging and transactions are cross-cutting concerns, so they live in aspects." |
| aspect | /ˈæs.pekt/ | module AOP | "The timing aspect wraps every method annotated with @Timed." |
| pointcut | /ˈpɔɪnt.kʌt/ | biểu thức chọn điểm áp | "The pointcut matches public methods in the service package." |
| advice | /ədˈvaɪs/ | code chạy tại điểm áp | "Around advice decides whether the method runs at all." |
| join point | /dʒɔɪn pɔɪnt/ | điểm có thể chen vào | "In Spring AOP the only join point is method execution." |
| weaving | /ˈwiː.vɪŋ/ | gắn aspect vào code | "AspectJ weaves at compile time or load time; Spring AOP uses runtime proxies." |
| precedence | /ˈpres.ə.dəns/ | độ ưu tiên | "The aspect with higher precedence runs first on the way in." |
| self-invocation | /self ˌɪn.vəˈkeɪ.ʃən/ | tự gọi method trong cùng object | "Self-invocation bypasses the proxy, so the advice never runs." |
| post-processor | /poʊst ˈprɑː.ses.ɚ/ | bộ xử lý sau | "The auto-proxy creator is a bean post-processor." |
| eagerly | /ˈiː.ɡɚ.li/ | sớm, ngay lập tức | "That service was created eagerly for a post-processor and lost its proxy." |
