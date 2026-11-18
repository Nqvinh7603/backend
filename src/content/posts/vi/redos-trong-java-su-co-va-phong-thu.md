---
title: "ReDoS trong Java: sự cố thật, timeout tự làm và checklist phòng thủ"
description: "Hai sự cố ReDoS nổi tiếng (Stack Overflow 2016, Cloudflare 2019) và bề mặt tấn công ở backend Java; cách phòng thủ khi java.util.regex không có timeout: viết pattern không mơ hồ, giới hạn input (và vì sao @Size không đủ), CharSequence có deadline, RE2/J, StackOverflowError với alternation; rồi xét lại từng best practice của slide bằng số đo trên JDK 21."
date: 2026-11-18
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [redos, regex, input-validation, re2j, timeout]
---

> Cụm bài **Regex**: [1. Cú pháp, Java API và bài tập validate](/posts/regex-cu-phap-va-bai-tap) · [2. Bài tập: cấu hình mạng, log sang CSV, lookbehind, dòng trùng](/posts/regex-bai-tap-log-lookbehind-dong-trung) · [3. Engine, backtracking và catastrophic backtracking](/posts/regex-engine-backtracking-va-redos) · **4. ReDoS trong Java: sự cố và phòng thủ**

ReDoS (Regular expression Denial of Service) là kiểu sự cố mà một request duy nhất, với payload vài chục ký tự được chọn khéo, làm một thread chạy 100% CPU trong nhiều giây. Không có exception, không có log lỗi. Vài chục request như vậy đủ làm cạn thread pool của một service Spring Boot, và health check bắt đầu timeout.

[Bài 3](/posts/regex-engine-backtracking-va-redos) giải thích vì sao chuyện này xảy ra: engine backtracking của Java phải thử mọi cách chia input khi pattern mơ hồ, và trên JDK 21 vẫn còn những pattern chạy theo hàm mũ (lặp có giới hạn `{n,m}`, backreference, lồng ba tầng) hoặc đa thức (`.*.*=.*`, `\s+$` với `find()`). Bài này đi tiếp phần thực chiến: hai sự cố thật, bề mặt tấn công ở backend Java, các lớp phòng thủ khi `java.util.regex` không có timeout, và xét lại từng best practice của slide khoá học bằng số đo. Mọi con số đo trên JDK 21 bằng vòng lặp thô (không phải JMH), nên hãy xem như độ lớn.

## 1. ReDoS trên production

**Stack Overflow, tháng 7/2016.** Trang chủ ngừng phục vụ khoảng 34 phút. Một bài viết có khoảng 20.000 ký tự khoảng trắng liên tiếp, và code trim dùng regex dạng `^[\s\u200c]+|[\s\u200c]+$`. Với nửa sau, engine thử bắt đầu ở từng ký tự khoảng trắng, nuốt hết dãy khoảng trắng, rồi thất bại vì cuối dãy không phải cuối chuỗi: khoảng 20.000 + 19.999 + ... ≈ 200 triệu bước cho một lần render trang. Trang đó lại nằm trên trang chủ, nên load balancer đánh dấu server không khoẻ. Đúng dạng `\s+$` đã đo ở [bài 3](/posts/regex-engine-backtracking-va-redos): 20.000 khoảng trắng mất 630 ms trên JDK 21.

**Cloudflare, tháng 7/2019.** Một rule mới của WAF chứa đoạn `.*(?:.*=.*)`, được triển khai đồng loạt ra toàn mạng. CPU của các máy xử lý HTTP lên 100% và lưu lượng toàn cầu rớt khoảng 27 phút. Đây là dạng `.*.*=.*`: ba `.*` liền nhau chia nhau cùng một đoạn input, chi phí bậc ba. Bài học Cloudflare rút ra gồm cả kỹ thuật (chuyển sang engine có bảo đảm thời gian, RE2 hoặc engine của Rust) lẫn quy trình (rule WAF cũng phải triển khai từ từ như code).

Bề mặt tấn công điển hình ở backend Java:

- Validate input bằng `@Pattern` trên DTO, ô tự do như tên, địa chỉ, mô tả.
- Parse header (`User-Agent`, `Accept-Language`), URL, query string bằng regex tự viết.
- Xử lý log hoặc dữ liệu import, nơi một dòng bất thường dài hàng MB.
- Tính năng cho người dùng nhập regex: tìm kiếm, filter, rule alert.
- Thư viện bên thứ ba: đã có nhiều CVE ReDoS trong thư viện parse user-agent, validate email, markdown.

:::pitfall[ReDoS không để lại exception hay log lỗi]{level=senior}
Một request bị ReDoS chỉ làm một thread chạy 100% CPU. Không có stack trace, không có log lỗi, request chỉ "chậm". Vài chục request như vậy làm thread pool của Tomcat cạn, health check timeout, autoscaler thêm pod, và pod mới cũng bị chiếm tiếp. Cách nhận ra: thread dump (`jcmd <pid> Thread.print`) cho thấy nhiều thread `RUNNABLE` với stack sâu toàn `java.util.regex.Pattern$Loop.match`, `Pattern$GroupTail.match`, `Pattern$CharProperty.match`. Profiler hay JFR cho thấy CPU dồn vào `java.util.regex`.
:::

## 2. Phòng thủ trong Java

### 2.1. Viết pattern không mơ hồ

Cách sửa tận gốc là bảo đảm mỗi đoạn input chỉ có **một** cách khớp. Ba bản sửa, đo trên cùng input xấu:

| Pattern dễ tổn thương | Bản sửa | Trước | Sau |
|---|---|---|---|
| `^([a-zA-Z0-9]+[._-]?){1,20}@[a-z]+\.com$` | `^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*@[a-z]+\.com$` | 15,7 s (n=30) | 0 ms |
| `\s+$` (dùng `find`) | `(?<!\s)\s+$`, hoặc `String.stripTrailing()` | 630 ms (n=20.000) | 0 ms |
| `.*.*=.*` (dùng `find`) | `^[^=]*=.*` | 87 s (n=5.000) | 0 ms |

Các mẹo đứng sau những bản sửa:

- Thay `.` bằng lớp ký tự phủ định nói rõ ranh giới: `[^=]*=` thay cho `.*=`.
- Bắt buộc dấu phân cách giữa các lần lặp: `\w+(?:\s\w+)*` thay cho `(\w+\s?)*`.
- Neo điểm bắt đầu khi biết chắc: `^[^=]*=` chỉ thử ở vị trí 0, còn `[^=]*=` không neo vẫn thử ở n vị trí (đo được 670 ms với n=20.000).
- Dùng lookbehind để chỉ bắt đầu ở đầu một dãy: `(?<!\s)\s+$`.
- Possessive hoặc atomic group khi phần phía sau không cần lấy lại ký tự: `\s++$` giảm từ 630 ms xuống 142 ms nhưng vẫn bậc hai, vì nó không bớt được số vị trí bắt đầu. Possessive giúp, nhưng không thay được việc bỏ sự mơ hồ.

### 2.2. Giới hạn độ dài input trước khi chạy regex

Mọi pattern backtracking đều rẻ khi input ngắn. Giới hạn độ dài là lớp phòng thủ rẻ nhất: ô tên 100 ký tự, header vài KB, dòng log cắt ở 10 KB trước khi parse.

:::pitfall[`@Size` không chặn được `@Pattern` chạy trên input dài]{level=senior}
Khai báo `@Size(max = 100) @Pattern(regexp = "...") String name` trên DTO **không** có nghĩa `@Pattern` chỉ chạy khi `@Size` đã qua. Bean Validation kiểm mọi constraint trên field, và thứ tự không được bảo đảm, nên chuỗi 1 MB vẫn đi vào regex. Cách chặn thật: giới hạn kích thước request ở tầng ngoài (`server.tomcat.max-http-form-post-size`, giới hạn body của reverse proxy, `max-http-request-header-size`), dùng `@GroupSequence` để kiểm độ dài trước, hoặc kiểm `length()` trong code trước khi gọi `matcher`.
:::

### 2.3. Timeout: Java không có sẵn

`java.util.regex` không có tham số timeout (.NET có `Regex.MatchTimeout`, Java thì không). Cách hay được nghĩ tới đầu tiên là chạy trong một thread khác rồi `future.get(timeout)`. Nó không dừng được regex:

```java
Future<Boolean> f = executor.submit(() -> evil.matcher("a".repeat(30) + "!").matches());
try { f.get(100, TimeUnit.MILLISECONDS); }
catch (TimeoutException e) { f.cancel(true); }   // cancel trả true...
// ...nhưng worker vẫn chạy tiếp: đo được nó kết thúc sau 15,4 giây
```

:::pitfall[`Future.cancel(true)` không dừng được một regex đang chạy]{level=senior}
Chạy regex trong executor rồi `future.get(100, MILLISECONDS)` và `cancel(true)` khi hết giờ trông như một timeout. Thực tế `cancel(true)` chỉ đặt cờ interrupt cho worker thread, mà engine regex không bao giờ kiểm tra cờ đó. Mình đo với `^(a+){2,30}$` và 30 chữ `a` cộng `!`: `get()` hết giờ sau 100 ms, `cancel` trả `true`, nhưng worker vẫn chạy thêm và kết thúc sau 15,4 giây. Client đã nhận lỗi, còn CPU vẫn bị chiếm; dưới tải, executor đầy dần những thread không ai dừng được. Phải làm cho chính engine dừng, bằng `CharSequence` có deadline bên dưới.
:::

Cách dùng được: engine đọc input qua `CharSequence.charAt()` liên tục, nên bọc input trong một `CharSequence` tự ném exception khi quá hạn:

```java
final class DeadlineCharSequence implements CharSequence {
    private final CharSequence inner;
    private final long deadlineNanos;

    DeadlineCharSequence(CharSequence inner, long deadlineNanos) {
        this.inner = inner;
        this.deadlineNanos = deadlineNanos;
    }

    @Override public char charAt(int index) {
        if (System.nanoTime() > deadlineNanos) throw new RegexTimeoutException();
        return inner.charAt(index);
    }
    @Override public int length() { return inner.length(); }
    @Override public CharSequence subSequence(int start, int end) {
        return new DeadlineCharSequence(inner.subSequence(start, end), deadlineNanos);
    }
    @Override public String toString() { return inner.toString(); }
}

final class RegexTimeoutException extends RuntimeException {
    RegexTimeoutException() { super("regex evaluation exceeded its time budget", null, false, false); }
}

static boolean matchesWithin(Pattern p, CharSequence input, Duration budget) {
    long deadline = System.nanoTime() + budget.toNanos();
    return p.matcher(new DeadlineCharSequence(input, deadline)).matches();
}
```

Với `^(a+){2,30}$` và 32 chữ `a` cộng `!`, `matchesWithin(..., 100 ms)` ném exception sau đúng khoảng 100 ms; input bình thường như "aaaa" vẫn trả `true`. Vài chi tiết:

- Exception tắt stack trace (`writableStackTrace = false`) vì nó là luồng điều khiển, không phải bug.
- `System.nanoTime()` ở mỗi `charAt` tốn vài chục nanosecond. Nếu thấy đáng kể, chỉ kiểm tra mỗi 1.000 lần gọi bằng một bộ đếm.
- Bắt `RegexTimeoutException` ở tầng gọi và trả 400 cho input, kèm một metric để biết có ai đang thử tấn công.
- Cách này không dừng được regex đang chạy trong thư viện bên thứ ba nếu thư viện tự gọi `String.matches`.

### 2.4. Engine thời gian tuyến tính

Khi pattern do người dùng nhập, hoặc input lớn và không tin cậy, đổi engine an toàn hơn vá từng pattern. RE2/J (`com.google.re2j:re2j`) có API gần giống JDK:

```java
com.google.re2j.Pattern p = com.google.re2j.Pattern.compile(userSuppliedRegex);
boolean hit = p.matcher(line).find();   // thời gian tuyến tính theo độ dài input
```

Pattern dùng backreference hay lookaround sẽ bị RE2/J từ chối ngay lúc compile, và đó chính là hành vi mình muốn với regex do người ngoài nhập. (Đoạn này mình không chạy trong bài vì cần thêm dependency.)

### 2.5. `StackOverflowError` với alternation trong vòng lặp

Engine của Java đệ quy cho mỗi lần lặp của một group có alternation. Với `(a|b)*` trên chuỗi "abab..." dài, stack bị đào sâu theo độ dài input:

| Input | `(a\|b)*` | `[ab]*` | `(?:a\|b)*+` |
|---|---|---|---|
| 1.000 ký tự | true | true | true |
| 5.000 ký tự | `StackOverflowError` | true | true |
| 100.000 ký tự | `StackOverflowError` | true | true |

(Thread mặc định 2 MB stack trên macOS ARM. Trên Linux x64 mặc định 1 MB nên ngưỡng còn thấp hơn; với `-Xss512k` thì 1.000 ký tự đã tràn.)

:::pitfall[`(a|b)*` trên input dài làm `StackOverflowError`, còn `[ab]*` thì không]{level=senior}
Alternation của từng ký tự đơn trong một group có quantifier khiến engine của Java đệ quy một tầng cho mỗi lần lặp: `(a|b)*` tràn stack với chuỗi 5.000 ký tự trên thread 2 MB. `StackOverflowError` là `Error`, đi xuyên qua các `catch (Exception e)`, và có thể làm chết thread của consumer. Sửa: dùng lớp ký tự `[ab]*` (một node, không đệ quy), hoặc group possessive `(?:a|b)*+`. Cùng loại: `(.|\n)*` để khớp nhiều dòng; thay bằng `[\s\S]*` hoặc cờ `DOTALL`.
:::

### 2.6. Phát hiện sớm bằng công cụ

- SonarQube và SonarLint có rule cảnh báo regex có thể backtracking quá mức (S5852) và rule về stack overflow của regex (S5998).
- CodeQL có query `java/redos` và `java/polynomial-redos`, chạy được trong GitHub code scanning.
- Fuzz pattern quan trọng bằng input dài sinh tự động trong unit test, với một timeout cho test (`@Timeout(1)` của JUnit 5).

## 3. Nhìn lại best practice của slide

| Lời khuyên của slide | Đánh giá |
|---|---|
| Compile một lần | **Đúng.** `String.matches` compile lại mỗi lần gọi. Mình đo thô 1 triệu lần validate email: khoảng 500 ns/lần với `String.matches`, 240 ns/lần với `static final Pattern`. Chênh lệch gấp đôi và sinh thêm rác; với vài nghìn request mỗi giây vẫn chưa phải nút thắt, nhưng là việc miễn phí nên cứ làm. |
| Đừng làm mọi thứ thành tuỳ chọn; nghĩ về cái không được khớp | **Đúng, và quan trọng hơn ta nghĩ.** Pattern toàn `?` và `*` vừa khớp nhầm (chuỗi rỗng cũng hợp lệ), vừa tạo nhiều cách khớp cho cùng một input, tức là nguyên liệu của backtracking. |
| Dùng `*`, `+` tiết kiệm | **Đúng một nửa.** Vấn đề không nằm ở số lượng quantifier mà ở quantifier **chồng lấn** nhau. `[^,]*,[^,]*` an toàn dù có hai `*`. |
| Tận dụng lazy `+?` | **Cẩn thận.** Lazy đổi thứ tự thử chứ không bớt số phương án; trên input thất bại, nó tốn ngang greedy. Lớp ký tự phủ định thường tốt hơn. |
| Dùng lớp ký tự phủ định thay cho dấu chấm | **Đúng.** Nó vừa nói rõ ý, vừa xoá phần chồng lấn: `"[^"]*"` không thể chạy quá dấu `"` đóng. |
| Capture group đắt, dùng `(?:)` | **Đúng về đọc hiểu, phóng đại về hiệu năng.** Mình đo `(\w+)@(\w+)\.(\w+)` và bản non-capturing: 77–85 ns so với 75–81 ns, gần như ngang nhau. Lý do thật để dùng `(?:)`: số thứ tự nhóm không bị lệch khi thêm nhóm, và người đọc biết nhóm đó không được dùng. |
| Tránh pattern hàm mũ, ví dụ `^(\w*)*$` | **Đúng về nguyên tắc, nhưng ví dụ đã lỗi thời trên Java.** JDK 21 chạy chính ví dụ này tức thì ([bài 3, mục 3.2](/posts/regex-engine-backtracking-va-redos)); các dạng `{n,m}`, backreference, lồng ba tầng và đa thức vẫn nguy hiểm. |
| Thêm timeout nếu có thể | **Đúng, nhưng Java không có sẵn.** Phải tự làm bằng `CharSequence` có deadline (mục 2.3 ở trên); `Future.cancel` không có tác dụng. |

:::tradeoff[Regex hay code tay cho validate và parse trên đường nóng]{level=senior}
- **Regex**: ngắn, khai báo được trong annotation, dễ đổi. Đổi lại khó đọc khi dài, có rủi ro backtracking, và người review thường không thấy được rủi ro đó.
- **Code tay** (vòng lặp `charAt`, `indexOf`, `Character.isDigit`): dài hơn nhưng thời gian luôn tuyến tính, lỗi rõ ràng, và JIT tối ưu rất tốt. Hợp với định dạng đơn giản và chạy cực nhiều: parse header, tách key=value, kiểm mã số.
- **Parser hoặc thư viện chuyên dụng** (`URI`, `InetAddress`, `LocalDate.parse`, Jackson): đúng hơn cả hai với định dạng có chuẩn.
- Chọn regex khi pattern ngắn, đã review và test với input xấu, input có giới hạn độ dài. Còn lại, ưu tiên thư viện, rồi đến code tay.
:::

## Bài tập

### Bài 1: Review một validator

Đề: review đoạn code sau trong một PR.

```java
public record CreateCustomerRequest(
        @Pattern(regexp = "^([a-zA-Z]+\\s?){1,10}$") String fullName,
        String searchRule) {}

@Service
class CustomerService {
    List<Customer> search(CreateCustomerRequest req, List<Customer> all) {
        return all.stream()
                .filter(c -> c.note().matches(req.searchRule()))
                .toList();
    }
    String mask(String text, String secret) {
        return text.replaceAll(secret, "***");
    }
}
```

Lời giải, viết dưới dạng comment review:

- **TODO** (`fullName`): pattern có dạng `(X+\s?){1,10}`, là ReDoS trên JDK 21 (cùng dạng `^(\w+\s?){1,20}$` mất 13 giây với 30 ký tự). Sửa thành `^[\p{L}]+(?:\s[\p{L}]+){0,9}$`. Dùng `\p{L}` để nhận tên tiếng Việt có dấu, và thêm `@Size(max = 100)`, kèm giới hạn kích thước body ở tầng server vì `@Size` không chặn được `@Pattern`.
- **TODO** (`searchRule`): người dùng tự nhập regex, chạy bằng engine backtracking trên mọi bản ghi. Một rule như `(a+){2,30}$` làm treo thread. Hoặc đổi sang tìm kiếm thường (`contains`, full-text search), hoặc dùng RE2/J và compile một lần ngoài vòng lặp, kèm giới hạn độ dài rule. Hiện tại `String.matches` còn compile lại pattern cho **từng** bản ghi.
- **TODO** (`mask`): `secret` được dùng làm pattern. Nếu secret chứa `.` hay `+`, nó khớp sai chỗ; nếu chứa `(` thì ném `PatternSyntaxException`. Dùng `text.replace(secret, "***")`, thay theo nghĩa đen mọi chỗ, không qua regex.
- **NIT**: `^...$` thừa với `@Pattern`, vì Hibernate Validator dùng `matches()` và đã neo cả chuỗi; giữ lại cũng không sai, chỉ để người đọc khỏi thắc mắc.

## Câu hỏi phỏng vấn

### Mid

:::interview[Một form validate tên bằng `@Pattern`. Bạn kiểm tra gì để chắc nó không thành điểm ReDoS?]{level=mid}
Pattern có quantifier lồng nhau hoặc lặp có giới hạn của một group chứa phần tuỳ chọn không (`(\w+\s?){1,20}`); nếu có thì viết lại cho mỗi input chỉ có một cách khớp (`\w+(?:\s\w+){0,19}`). Input có bị giới hạn độ dài **trước** khi tới regex không: `@Size` đứng cạnh không đủ vì thứ tự kiểm constraint không được bảo đảm, cần giới hạn body ở server hoặc `@GroupSequence`. Cuối cùng, một unit test với input dài xấu nhất kèm `@Timeout`.
:::

:::interview[Vì sao `\s+$` dùng với `find()` lại chậm, dù không có quantifier lồng nhau?]{level=mid}
`find()` thử bắt đầu ở từng vị trí. Với n khoảng trắng rồi một ký tự khác, từ mỗi vị trí khoảng trắng `\s+` nuốt hết phần còn lại của dãy rồi `$` thất bại, tổng cộng khoảng n²/2 bước: 20.000 khoảng trắng mất 630 ms, và đây đúng là sự cố của Stack Overflow năm 2016. Sửa bằng `(?<!\s)\s+$` để chỉ bắt đầu ở đầu dãy, hoặc không dùng regex: `stripTrailing()`.
:::

### Senior

:::interview[Service Java của bạn bỗng ăn 100% CPU, không có log lỗi. Làm sao biết có phải ReDoS không?]{level=senior}
Lấy vài thread dump cách nhau vài giây (`jcmd <pid> Thread.print`). Nếu nhiều thread `RUNNABLE` có stack sâu toàn frame `java.util.regex.Pattern$...match`, và cùng một frame code ứng dụng đứng ở đáy, thì gần như chắc chắn. JFR hoặc async-profiler cho flame graph rõ hơn. Tìm request gây ra từ access log (request chậm, payload dài), tái hiện bằng unit test, sửa pattern, rồi thêm giới hạn độ dài input và timeout bằng `CharSequence` có deadline.
:::

:::interview[Java có timeout cho regex không? Bạn làm thế nào?]{level=senior}
Không có. `Future.get(timeout)` rồi `cancel(true)` không dừng được, vì engine không kiểm tra cờ interrupt; thread vẫn chạy tới khi regex xong. Cách dùng được là bọc input trong một `CharSequence` mà `charAt` ném exception khi quá deadline, vì engine gọi `charAt` liên tục. Kèm theo: giới hạn độ dài input, và với pattern do người dùng nhập thì dùng engine thời gian tuyến tính như RE2/J.
:::

:::interview[Vì sao `(a|b)*` có thể làm `StackOverflowError`, và vì sao lỗi này nguy hiểm?]{level=senior}
Engine của Java đệ quy một tầng cho mỗi lần lặp của group có alternation, nên độ sâu stack tăng theo độ dài input: trên thread 2 MB, chuỗi 5.000 ký tự đã tràn. `StackOverflowError` là `Error`, không bị `catch (Exception e)` bắt, nên có thể giết thread của consumer hoặc worker. Sửa bằng lớp ký tự `[ab]*`, group possessive, hoặc `[\s\S]*` thay cho `(.|\n)*`.
:::

:::interview[Bạn đưa ra checklist review regex nào cho team?]{level=senior}
Pattern là `static final`, không dùng `String.matches/replaceAll` trên đường nóng. Có anchor đúng chỗ. Không có quantifier lồng nhau hay alternation chồng lấn; dùng lớp ký tự phủ định thay cho `.*` ở giữa pattern. Input được giới hạn độ dài trước khi chạy regex. Có unit test với case phải khớp, case gần giống không được khớp, và input xấu dài có `@Timeout`. Pattern hay input từ bên ngoài thì dùng RE2/J. Dữ liệu người dùng đưa vào pattern thì bọc `Pattern.quote`, đưa vào chuỗi thay thế thì bọc `Matcher.quoteReplacement`.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| ReDoS | /ˈriːdɒs/ | tấn công từ chối dịch vụ qua regex | "A single crafted request was enough to cause a ReDoS." |
| thread dump | /θred dʌmp/ | ảnh chụp stack của mọi thread | "The thread dump showed dozens of threads deep inside Pattern$Loop.match." |
| time budget | /taɪm ˈbʌdʒɪt/ | ngân sách thời gian | "Each match gets a 100-millisecond time budget." |
| untrusted input | /ʌnˈtrʌstɪd ˈɪnpʊt/ | input không tin cậy | "Never run a backtracking regex on untrusted input without a length limit." |
| stack overflow | /stæk ˈəʊvəfləʊ/ | tràn stack | "Alternation inside a star recursed once per character and overflowed the stack." |
| catastrophic backtracking | /ˌkætəˈstrɒfɪk ˈbækˌtrækɪŋ/ | quay lui bùng nổ | "Nested quantifiers caused catastrophic backtracking on a 30-character input." |
| linear time | /ˈlɪniər taɪm/ | thời gian tuyến tính | "RE2 guarantees linear time in the size of the input." |
| defence in depth | /dɪˈfens ɪn depθ/ | phòng thủ nhiều lớp | "A length limit, a safer pattern and a time budget give us defence in depth." |
| staged rollout | /steɪdʒd ˈrəʊlaʊt/ | triển khai từng phần | "Cloudflare now ships WAF rules through a staged rollout, just like code." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
