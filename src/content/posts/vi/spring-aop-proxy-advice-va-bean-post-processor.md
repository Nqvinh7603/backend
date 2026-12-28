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
- Retry phải bọc ngoài `@Transactional`: mỗi lần thử một transaction. `@Retryable` có sẵn của Spring 7 làm đúng việc này.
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

`OrderService` có hai method gắn `@Timed` là `placeOrder()` và `audit()`. Dòng cuối của `placeOrder()` gọi `this.audit()`. Chạy cả ngày, dashboard có đủ số đo của `placeOrder`, còn `audit` đứng ở 0 lần. Log không có lỗi nào.

`@Timed` là annotation của team, đằng sau nó là đoạn code này:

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

Cả class gọi là aspect: một việc phải lặp ở nhiều nơi được gom về một chỗ. Biểu thức trong `@Around` chọn những method sẽ bị chen vào (pointcut), phần thân là việc cần làm (advice). Đoạn này viết đúng. Muốn biết vì sao `audit` im lặng thì phải xem ai là người gọi nó.

## Ai gọi vào proxy, ai không

Spring để nguyên class của bạn. Lúc khởi động, nó tạo thêm một object đứng trước, gọi là proxy, rồi đưa proxy cho mọi bean cần `OrderService`. Controller gọi `placeOrder()` là gọi vào proxy. Proxy chạy advice, sau đó mới gọi sang object thật.

```mermaid
flowchart LR
  C["Bean khác gọi"] --> P["Proxy: chạy advice"]
  P --> T["Object thật"]
  T -- "this.audit()" --> T
  BPP["BPP after-init"] -. "tạo" .-> P
```

Tới đây code đang chạy bên trong object thật, và `this` là chính nó. `this.audit()` gọi thẳng, proxy không hay biết. `@Transactional`, `@Async`, `@Cacheable` dùng chung cơ chế này nên cũng chung cái bẫy này.

Cách mình hay chọn là chuyển `audit` sang một bean khác. Inject chính mình bằng `@Lazy` cũng chạy, nhưng người đọc sau sẽ không hiểu vì sao một class lại cần chính nó. AspectJ thì gắn thẳng vào bytecode nên bắt được cả lời gọi nội bộ, đổi lại phải thêm một bước vào quá trình build hoặc khởi động. Ứng dụng nghiệp vụ thường ít khi cần tới.

Có một ca khác trông giống hệt. Spring Boot mặc định tạo proxy bằng cách sinh lớp con (CGLIB), mà lớp con không ghi đè được method `private`, `static` hay `final`. Aspect bỏ qua cả ba. Với `final` thì method còn chạy ngay trên object proxy, nơi các field của bạn đều `null`, nên thường bạn gặp `NullPointerException` trước khi nhận ra aspect không chạy.

## Khi có aspect thứ hai

Giờ thêm một aspect kiểm quyền. Nó nên đứng ngoài cùng, để request bị từ chối không kịp mở transaction hay làm bẩn số đo. Đặt `@Order(1)` cho nó, `@Order(2)` cho phần đo giờ. Số nhỏ hơn thì vào trước và ra sau, như lớp vỏ ngoài.

`@Transactional` mặc định có thứ tự thấp nhất, tức nằm sát method. Aspect tự viết mà quên `@Order` cũng rơi vào mức đó, và khi hai bên bằng nhau thì Spring không hứa cái nào bọc cái nào. Với log thì sao cũng được. Với retry thì hỏng việc: nằm trong transaction, lần thử thứ hai chạy trên một transaction đã bị đánh dấu phải rollback.

Từ Spring 7 bạn không cần tự viết aspect retry nữa. Bật `@EnableResilientMethods` rồi gắn `@Retryable` lên method `@Transactional`. Chạy thử với một method ném lỗi ở lần đầu, transaction thứ nhất rollback xong, transaction mới mở ra rồi mới tới lần thử hai.

## Bean ra đời trước cả bộ tạo proxy

Proxy do một `BeanPostProcessor` (BPP) tạo ra. BPP là chỗ Spring cho bạn xem từng bean vừa dựng xong và trả về một object khác nếu muốn. Bản thân BPP cũng là bean, nên Spring phải tạo chúng trước mọi bean thường.

Giả sử bạn viết một BPP nhận `AuditService` qua constructor. Để tạo được BPP, Spring phải tạo `AuditService` ngay lúc đó, khi bộ tạo proxy có thể còn chưa sẵn sàng. `AuditService` sẽ sống tới hết đời app mà không có proxy: `@Transactional` trên nó không mở transaction, `@Async` chạy đồng bộ. Dấu hiệu duy nhất là một dòng WARN lúc khởi động:

```text
Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)
```

Khai báo BPP bằng method `@Bean static` và đừng đưa bean nghiệp vụ vào constructor của nó. Buộc phải dùng thì nhận `ObjectProvider<AuditService>` rồi lấy ra lúc xử lý bean. Nếu chỉ cần khởi tạo cho một bean, `@PostConstruct` là đủ, khỏi viết BPP.

Vì các lỗi này đều im lặng, mỗi aspect nên có một test: gọi method từ bean khác, đếm số lần advice chạy, và kiểm `AopUtils.isAopProxy(bean)` là `true`. Giữ pointcut hẹp nữa. `execution(* *(..))` khớp cả bean của framework, app khởi động chậm đi thấy rõ.

## Bài tập

### Bài 1: Đoán thứ tự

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

### Bài 2: Thêm retry rồi mà vẫn lỗi

AI thêm một aspect retry tự viết, không có `@Order`, cho một method `@Transactional` hay gặp deadlock. Log vẫn đầy `UnexpectedRollbackException`. Giải thích và sửa.

::::deep[Lời giải Bài 2]
Aspect retry không có `@Order` nên ngang hàng với `@Transactional`, ai bọc ai là may rủi. Ở đây nó rơi vào trong: lần thử hai vẫn dùng transaction cũ, đã bị đánh dấu chỉ được rollback, nên tới lúc commit thì ném `UnexpectedRollbackException`.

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
