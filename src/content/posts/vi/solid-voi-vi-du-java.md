---
title: "SOLID qua ví dụ Java: năm nguyên lý, cách nhận ra vi phạm và khi nào không cần"
description: "Single Responsibility theo actor, Open/Closed bằng điểm mở rộng và khi nào switch trên sealed type tốt hơn, Liskov là hợp đồng (tiền điều kiện, hậu điều kiện, bất biến) kiểm bằng contract test, Interface Segregation theo vai trò, Dependency Inversion khác DI ở đâu, và cái giá của việc áp SOLID quá tay."
date: 2026-11-19
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [solid, srp, liskov-substitution, dependency-inversion, oop-design]
---

"Giải thích SOLID" mở màn rất nhiều buổi phỏng vấn, và năm định nghĩa thuộc lòng thường bị hỏi vặn ngay: "đo SRP thế nào", "OCP có luôn tốt không", "DIP khác DI ra sao". Bài này đi qua năm nguyên lý với ví dụ Java từ hệ thống đặt phòng, cách nhận ra vi phạm và giới hạn của từng nguyên lý.

:::summary
- SOLID giảm **chi phí thay đổi**. **S**: một class chỉ có một **actor** yêu cầu nó thay đổi, không phải "một method".
- **O**: biến thể mới = class mới qua điểm mở rộng; tập biến thể đóng thì `switch` trên sealed type cũng hợp lệ.
- **L**: lớp con không đòi nhiều hơn (tiền điều kiện), không hứa ít hơn (hậu điều kiện), giữ bất biến.
- **I**: interface nhỏ theo vai trò client. **D**: nghiệp vụ và hạ tầng cùng phụ thuộc abstraction do **phía nghiệp vụ** định nghĩa.
- Bẫy số 1: thêm interface, factory khi chưa có biến thể thứ hai; chờ thay đổi thật rồi mới mở rộng.

**Hình dung:** căn bếp tốt: mỗi người một việc (S), món mới thì thêm công thức chứ không đập bếp (O), đầu bếp thay ca nấu đúng thực đơn (L), người rửa bát không phải học cầm dao (I), ổ cắm chuẩn nên nồi cơm hãng nào cũng cắm được (D).
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  CHG["Yêu cầu thay đổi"] --> S["S: ai yêu cầu? tách theo actor"]
  CHG --> O["O: biến thể mới? thêm class qua điểm mở rộng"]
  O --> L["L: cài đặt mới giữ hợp đồng"]
  L --> CT["Contract test cho mọi cài đặt"]
  CHG --> I["I: client chỉ thấy method nó dùng"]
  CHG --> D["D: nghiệp vụ sở hữu interface, hạ tầng implement"]
  D --> DI["DI/Spring: lắp ráp ở composition root"]
```

::::sheet
### SOLID để làm gì
SOLID là năm cách giảm **chi phí thay đổi**: một thay đổi nghiệp vụ chạm ít file, ít người, ít test hơn.

| Chữ | Ý một dòng |
| --- | --- |
| S, O | Một actor một class; thêm biến thể bằng class mới |
| L | Lớp con giữ hợp đồng lớp cha |
| I, D | Interface theo vai trò; nghiệp vụ sở hữu interface |

### Một actor, một lý do thay đổi
SRP không phải "ít method": class chỉ phục vụ **một actor**, tức một nhóm người có thể yêu cầu nó đổi. Báo cáo mẫu trộn tài chính, vận hành và IT.

```mermaid
flowchart TD
  J["DailyReportJob: điều phối"] --> R["RevenueCalculator: tài chính"]
  J --> C["CsvFormatter: vận hành"]
  J --> S["ReportSender: gửi mail"]
```

### Thêm biến thể qua điểm mở rộng
OCP: thêm loại khách STAFF giảm 30% bằng một class mới implement **`DiscountPolicy`**, `RevenueCalculator` không đổi dòng nào.

```java
interface DiscountPolicy {
  boolean supports(CustomerType type);
  BigDecimal apply(BigDecimal amount);
}
// Spring inject List<DiscountPolicy>
```

### Hợp đồng của lớp con
LSP: chỗ nào chạy đúng với kiểu cha phải chạy đúng với mọi kiểu con. Compiler chỉ kiểm chữ ký; **hợp đồng hành vi** phải kiểm bằng contract test.

- Tiền điều kiện không mạnh hơn cha
- Hậu điều kiện không yếu hơn cha
- Bất biến giữ nguyên
- Không ném `RuntimeException` mới mà client không lường

### Interface nhỏ và hướng phụ thuộc
ISP: client chỉ thấy method nó dùng. DIP: interface như `ReportSender` đặt ở **package nghiệp vụ**, hạ tầng implement; DI chỉ là cách lắp ráp.

| Khái niệm | Trả lời câu hỏi |
| --- | --- |
| DIP | Interface đặt ở đâu, ai import ai |
| IoC | Ai điều khiển luồng chạy |
| DI | Object lấy dependency bằng cách nào |

### Khi nào SOLID gây hại
Áp cho thay đổi tưởng tượng chỉ thêm class và tầng gián tiếp. Đo bằng **chi phí thay đổi**, không bằng số nguyên lý tuân thủ.

- Interface một cài đặt thường thừa, trừ ranh giới hạ tầng
- Rule of three: biến thể thứ ba thì rút điểm mở rộng
- Mười class luôn sửa cùng nhau tệ hơn một class

### Ghi nhớ
- S: tách theo actor, không theo số method.
- O: tập biến thể đóng thì sealed + `switch` cũng hợp lệ.
- I: method rỗng hoặc `UnsupportedOperationException` là dấu hiệu vi phạm.
- D: abstraction thuộc về phía nghiệp vụ.
### Điểm phỏng vấn
- Trách nhiệm trong SRP là gì? → Một actor có thể yêu cầu class thay đổi.
- DIP khác DI thế nào? → DIP là hướng phụ thuộc, DI là kỹ thuật lắp ráp.
- Ví dụ vi phạm LSP? → Lớp con ném exception với đầu vào cha nhận.
### Lỗi thường gặp
- Tạo interface, factory "để sau này mở rộng" khi chỉ có một cài đặt.
- Interface "của nghiệp vụ" trả `Page<BookingEntity>` của Spring Data.
- Tách microservice chỉ vì SRP.
::::

## 1. Single Responsibility: một actor, một lý do thay đổi

**Ý chính:** class chỉ phục vụ **một actor**, tức một nhóm người có thể yêu cầu nó đổi; hai nhóm là hai trách nhiệm.

```java
// Ba actor trong một class: tài chính (cách tính tiền), vận hành (định dạng báo cáo), IT (gửi mail)
public class BookingReportService {
    public void sendDailyReport(List<Booking> bookings) {
        StringBuilder csv = new StringBuilder("code,type,net\n");
        for (Booking b : bookings) {
            BigDecimal net = switch (b.type()) {                  // tài chính đổi chiết khấu: sửa ở đây
                case REGULAR -> b.amount();
                case VIP -> b.amount().multiply(new BigDecimal("0.90"));
                case CORPORATE -> b.amount().multiply(new BigDecimal("0.85"));
            };
            csv.append(b.code()).append(',').append(b.type()).append(',').append(net).append('\n');  // vận hành đổi cột: sửa ở đây
        }
        new SmtpClient("smtp.hotel.vn", 587).send("finance@hotel.vn", csv.toString());              // đổi nhà cung cấp mail: sửa ở đây
    }
}
```

| Cách đo vi phạm (dùng trong code review) | Dấu hiệu |
| --- | --- |
| **Tên** | `Manager`, `Helper`, `Util` hoặc cần chữ "And" (`CalculateAndSend`) |
| **Ai yêu cầu** | Ticket gần nhất đến từ nhiều nhóm |
| **Thay đổi cùng nhau** | `git log` xen kẽ commit "sửa định dạng" và "sửa chiết khấu" |
| **Test** | Test cách tính tiền mà phải dựng SMTP giả |

Tách theo actor: `RevenueCalculator` (tài chính), `CsvFormatter` (vận hành), `ReportSender` (hạ tầng gửi), `DailyReportJob` chỉ điều phối. Lời giải đầy đủ ở Bài tập 1.

:::pitfall[SRP không có nghĩa là chia càng nhỏ càng tốt]{level=mid}
Tách class 200 dòng gắn kết chặt thành mười class 20 dòng luôn sửa cùng nhau là làm **tệ** hơn: thay đổi chạm mười file thay vì một. Gom thứ thay đổi cùng nhau, tách thứ thay đổi vì lý do khác nhau.
:::

::::deep[SRP và cohesion]
- SRP không nói "class chỉ làm một việc" hay "ít method".
- SRP và cohesion (độ gắn kết) là hai mặt của một vấn đề. Một class 20 method vẫn đúng SRP nếu cả 20 cùng phục vụ một actor (ví dụ một `Money` value object với đủ phép toán).
- Đo "thay đổi cùng nhau": các nhóm method có bao giờ đổi độc lập không.
- Cách đặt tên và tách hàm ở [clean code](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
::::

## 2. Open/Closed: mở để mở rộng, đóng để sửa đổi

**Ý chính:** "thêm một biến thể" (loại khách, cổng thanh toán, kênh thông báo) nghĩa là thêm class mới qua điểm mở rộng, không mở lại class đang chạy ổn.

```java
interface DiscountPolicy {
    boolean supports(CustomerType type);
    BigDecimal apply(BigDecimal amount);
}

final class RevenueCalculator {
    private final List<DiscountPolicy> policies;           // Spring inject mọi bean DiscountPolicy
    RevenueCalculator(List<DiscountPolicy> policies) { this.policies = List.copyOf(policies); }

    BigDecimal net(Booking b) {
        return policies.stream().filter(p -> p.supports(b.type())).findFirst()
                .orElseThrow(() -> new IllegalStateException("no policy for " + b.type()))
                .apply(b.amount());
    }
}
// Thêm khách STAFF giảm 30%: thêm một class implement DiscountPolicy, RevenueCalculator không đổi dòng nào.
```

Dấu hiệu vi phạm: `switch`/`if-else` theo loại lặp ở nhiều nơi, `instanceof` rải rác, tính năng nào cũng sửa cùng một class trung tâm.

:::tradeoff[Đa hình hay `switch` trên sealed type]{level=senior}
| Cách | Thêm dễ | Hợp khi |
| --- | --- | --- |
| **Interface + nhiều class** (OCP cổ điển) | **Kiểu** mới (thêm class) | Tập biến thể mở: cổng thanh toán, plugin, quy tắc giá |
| **Sealed interface + `switch` theo pattern** | **Thao tác** mới (thêm một method chứa `switch`) | Tập đóng, ổn định: kết quả thanh toán, trạng thái đơn |

Ví dụ tập đóng: `Success | Declined | Pending`. Compiler bắt `switch` đủ trường hợp, nên sealed + `switch` không còn là "vi phạm OCP" nguy hiểm: không thể quên một chỗ.
:::

::::deep[Expression problem và bài liên quan]
- Hai cách mở rộng hai trục khác nhau, gọi là expression problem: interface làm thêm **thao tác** khó (sửa mọi class); sealed thì thêm kiểu mới và compiler chỉ ra mọi `switch` chưa xử lý.
- Điểm mở rộng có thể là interface, strategy, plugin. Class đang chạy ổn là class đã được test.
- Refactor đầy đủ với Strategy ở [design pattern qua refactor](/posts/design-pattern-qua-refactor), với registry các handler ở [Adapter và Factory](/posts/adapter-va-factory-pattern); sealed ở [sealed và pattern matching](/posts/java-17-21-record-sealed-pattern-matching).
::::

## 3. Liskov Substitution: lớp con giữ hợp đồng của lớp cha

**Ý chính:** chỗ nào chạy đúng với kiểu cha phải chạy đúng với mọi kiểu con, theo **hợp đồng hành vi**; compiler chỉ kiểm chữ ký.

| Quy tắc (Design by Contract) | Ví dụ vi phạm |
| --- | --- |
| **Tiền điều kiện không được mạnh hơn** | Cha nhận mọi key, con ném exception với key "chưa đăng ký" |
| **Hậu điều kiện không được yếu hơn** | Cha hứa "trả `true` thì đã trừ tiền", con trả `true` mà không trừ |
| **Bất biến giữ nguyên** | Số dư không âm, danh sách đã sắp xếp |
| **Không ném exception mới mà client không lường** | Java chặn checked exception mới, `RuntimeException` thì không |

```java
interface PaymentGateway {
    /** Trả về Charged thì tiền đã bị trừ thật ở phía ngân hàng. */
    ChargeResult charge(String orderId, Money amount);
}

// Vi phạm hậu điều kiện: "để test cho tiện" mà lọt lên staging hay production
class AlwaysSuccessGateway implements PaymentGateway {
    public ChargeResult charge(String orderId, Money amount) { return new Charged("fake-" + orderId); }
}
```

:::pitfall[Dấu hiệu LSP đang bị vi phạm]{level=mid}
- Client phải `instanceof` để xử lý riêng một lớp con ("nếu là `PremiumAccount` thì...").
- Lớp con override bằng thân rỗng, `return null`, hoặc `throw new UnsupportedOperationException()`.
- Test của lớp cha fail khi chạy với lớp con.

Sửa: tách interface (ISP), dùng composition thay kế thừa, hoặc coi đó là hai kiểu không có quan hệ cha con.
:::

::::deep[Ví dụ LSP khác]
- Hợp đồng chỉ test và review kiểm được.
- Ví dụ kinh điển `Square extends Rectangle` (setter làm vỡ bất biến của hình chữ nhật) ở [kế thừa và đa hình](/posts/ke-thua-dong-goi-va-da-hinh).
- **Collection chỉ đọc**: `List.of(...)` là một `List` nhưng `add` ném `UnsupportedOperationException`. JDK cố ý chọn vậy (optional operation, ghi trong Javadoc của `List`) để giữ số interface ít; cái giá là client nhận `List` không biết chắc gọi `add` được không. Trong API của bạn đừng bắt chước: nhận `Collection<? extends T>` để đọc, trả bản sao khi client cần sửa.
- Lớp con đổi ý nghĩa: `pop()` của "stack" mà lấy phần tử đầu (FIFO), `divide` trả 0 khi chia cho 0 thay vì báo lỗi như cha.
- Tách interface để lớp con không phải nhận hợp đồng nó không giữ được.
::::

## 4. Interface Segregation: interface theo vai trò của client

**Ý chính:** không bắt client phụ thuộc method nó không dùng; tách interface to thành role interface, một class vẫn implement được nhiều vai trò.

```java
// Interface "to": lễ tân phải mang method gán phòng, kế toán phải mang method check-in
interface HotelStaffOperations { void checkIn(Booking b); void assignRoom(Booking b, Room r); void issueInvoice(Booking b); }

// Theo vai trò
interface CheckInDesk   { void checkIn(Booking b); }
interface RoomAssigner  { void assignRoom(Booking b, Room r); }
interface Invoicing     { void issueInvoice(Booking b); }

class FrontDeskService implements CheckInDesk, RoomAssigner { ... }   // implement đúng vai trò nó có
```

Client và test chỉ thấy phần cần: mock một method thay vì mười.

::::deep[ISP trong Spring Data]
- Thay đổi ở một method không bắt biên dịch lại client không dùng nó.
- Repository kế thừa `JpaRepository` nhận hơn 30 method, gồm cả `deleteAll`; kế thừa `Repository<T, ID>` thì chỉ khai báo method cần dùng, service đọc-chỉ không gọi nhầm `delete` được.
- Ví dụ ISP với nhân viên khách sạn và `RoomAssignable` ở [abstract class và interface](/posts/abstract-class-va-interface).
::::

## 5. Dependency Inversion: nghiệp vụ sở hữu abstraction

**Ý chính:** nghiệp vụ và hạ tầng cùng phụ thuộc abstraction **do phía nghiệp vụ định nghĩa**, đặt ở package nghiệp vụ.

```java
// package booking.domain: nghiệp vụ nói nó cần gì, bằng ngôn ngữ của nó
public interface ReportSender { void send(String to, String body); }

// package booking.infra.mail: hạ tầng phụ thuộc vào domain, không ngược lại
public class SmtpReportSender implements ReportSender { ... }
```

| Khái niệm | Trả lời câu hỏi |
| --- | --- |
| Dependency Inversion (DIP) | Interface đặt ở đâu, ai `import` ai |
| Inversion of Control (IoC) | Ai điều khiển luồng chạy |
| Dependency Injection (DI) | Object lấy dependency bằng cách nào |

DI mà không DIP: Spring inject `JpaBookingRepository` cụ thể, hoặc interface "của nghiệp vụ" trả `Page<BookingEntity>`, thì nghiệp vụ vẫn dính hạ tầng.

::::deep[Hướng phụ thuộc và DIP không cần container]
- Module cấp cao (quy tắc nghiệp vụ) không phụ thuộc module cấp thấp (database, mail, HTTP client). "Đảo" là đảo hướng phụ thuộc trong mã nguồn so với hướng lời gọi lúc chạy.
- DIP là nguyên lý thiết kế; IoC là nguyên lý rộng hơn (framework gọi code của bạn); DI là kỹ thuật: dependency đưa từ ngoài vào (constructor). `Page<BookingEntity>` là kiểu của Spring Data.
- DIP mà không cần container: tự `new` adapter ở `main` rồi truyền vào.
- Đi sâu ở [IoC và DI](/posts/ioc-va-dependency-injection); DIP cho cả codebase thành hexagonal/clean architecture ở [kiến trúc codebase](/posts/kien-truc-layered-hexagonal-clean).
::::

## 6. Khi nào SOLID gây hại

**Ý chính:** SOLID giảm chi phí của thay đổi **đã biết hoặc rất có thể xảy ra**; áp cho thay đổi tưởng tượng chỉ thêm class và tầng gián tiếp.

- **Interface có đúng một cài đặt** thường thừa, trừ ranh giới hạ tầng (repository, gateway).
- **Rule of three**: biến thể thứ hai thì cân nhắc, thứ ba thì rút điểm mở rộng.
- **Đo bằng chi phí thay đổi**: số file, số test, số người review cho một thay đổi điển hình.

::::deep[SOLID ở mức hệ thống, KISS và YAGNI]
:::tradeoff[SOLID ở mức class và ở mức hệ thống]{level=senior}
| Class | Hệ thống |
| --- | --- |
| SRP | Một service một bounded context, một team sở hữu |
| OCP | API versioning và event: thêm consumer không sửa producer |
| LSP | Tương thích ngược: không đòi thêm field bắt buộc, không bớt field đã hứa |
| ISP | API theo client (BFF) |
| DIP | Ports and adapters |

Ở tầng hệ thống giá đắt hơn nhiều (network, vận hành): đừng tách microservice chỉ vì SRP.
:::

- Interface một cài đặt "để sau này mở rộng"; ranh giới hạ tầng là đúng tinh thần DIP vì test nghiệp vụ không cần hạ tầng thật.
- Rule of three: tới biến thể thứ ba bạn đã biết cái gì thật sự thay đổi. Đo bằng chi phí thay đổi, không bằng số nguyên lý được "tuân thủ".
- KISS và YAGNI (không làm thứ chưa cần) cân bằng với SOLID; xem phần độ phức tạp ở [clean code](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
- Ngưỡng "đáng làm" ở tầng hệ thống cũng cao hơn. Xem [ranh giới microservice](/posts/microservices-ranh-gioi-service).
::::

## Bài tập

### Bài 1: refactor báo cáo doanh thu theo S, O, D

**Đề:** refactor `BookingReportService` ở mục 1 sao cho: thêm loại khách mới không sửa class tính tiền; đổi định dạng báo cáo không chạm logic tiền; test được mà không cần SMTP. Chạy với ba booking 1.000.000 (REGULAR), 2.000.000 (VIP, giảm 10%), 4.000.000 (CORPORATE, giảm 15%).

::::deep[Lời giải Bài 1]
```java
import java.math.BigDecimal;
import java.util.*;

public class Report {
    enum CustomerType { REGULAR, VIP, CORPORATE }
    record Booking(String code, CustomerType type, BigDecimal amount) {}

    // O: thêm loại khách = thêm một policy
    interface DiscountPolicy { boolean supports(CustomerType t); BigDecimal apply(BigDecimal amount); }

    static final class NoDiscount implements DiscountPolicy {
        public boolean supports(CustomerType t) { return t == CustomerType.REGULAR; }
        public BigDecimal apply(BigDecimal a) { return a; }
    }

    static final class PercentDiscount implements DiscountPolicy {
        private final CustomerType type; private final int percent;
        PercentDiscount(CustomerType type, int percent) { this.type = type; this.percent = percent; }
        public boolean supports(CustomerType t) { return t == type; }
        public BigDecimal apply(BigDecimal a) {
            return a.multiply(BigDecimal.valueOf(100 - percent)).divide(BigDecimal.valueOf(100));
        }
    }

    // S: chỉ đổi khi quy tắc tính tiền đổi (tài chính)
    static final class RevenueCalculator {
        private final List<DiscountPolicy> policies;
        RevenueCalculator(List<DiscountPolicy> policies) { this.policies = List.copyOf(policies); }
        BigDecimal net(Booking b) {
            return policies.stream().filter(p -> p.supports(b.type())).findFirst()
                    .orElseThrow(() -> new IllegalStateException("no policy for " + b.type()))
                    .apply(b.amount());
        }
    }

    // S: chỉ đổi khi định dạng đổi (vận hành)
    static final class CsvFormatter {
        String format(List<Booking> bookings, RevenueCalculator calc) {
            StringBuilder sb = new StringBuilder("code,type,net\n");
            for (Booking b : bookings) {
                sb.append(b.code()).append(',').append(b.type()).append(',')
                  .append(calc.net(b).toPlainString()).append('\n');
            }
            return sb.toString();
        }
    }

    // D: interface thuộc phía nghiệp vụ; SMTP chỉ là một cài đặt
    interface ReportSender { void send(String to, String body); }

    static final class ConsoleSender implements ReportSender {
        public void send(String to, String body) { System.out.print("to " + to + ":\n" + body); }
    }

    // Chỉ điều phối, không chứa quy tắc
    static final class DailyReportJob {
        private final RevenueCalculator calc; private final CsvFormatter fmt; private final ReportSender sender;
        DailyReportJob(RevenueCalculator calc, CsvFormatter fmt, ReportSender sender) {
            this.calc = calc; this.fmt = fmt; this.sender = sender;
        }
        void run(List<Booking> bookings) { sender.send("finance@hotel.vn", fmt.format(bookings, calc)); }
    }

    public static void main(String[] args) {
        var calc = new RevenueCalculator(List.of(new NoDiscount(),
                new PercentDiscount(CustomerType.VIP, 10), new PercentDiscount(CustomerType.CORPORATE, 15)));
        var bookings = List.of(
                new Booking("B1", CustomerType.REGULAR, new BigDecimal("1000000")),
                new Booking("B2", CustomerType.VIP, new BigDecimal("2000000")),
                new Booking("B3", CustomerType.CORPORATE, new BigDecimal("4000000")));
        new DailyReportJob(calc, new CsvFormatter(), new ConsoleSender()).run(bookings);

        List<String> sent = new ArrayList<>();                 // "test": sender giả ghi lại nội dung
        new DailyReportJob(calc, new CsvFormatter(), (to, body) -> sent.add(body)).run(bookings);
        System.out.println("captured lines = " + sent.get(0).lines().count());
    }
}
```

```text
to finance@hotel.vn:
code,type,net
B1,REGULAR,1000000
B2,VIP,1800000
B3,CORPORATE,3400000
captured lines = 4
```

Kiểm lại theo thước đo ở mục 1: đổi chiết khấu VIP chỉ chạm một dòng cấu hình policy; thêm cột vào CSV chỉ chạm `CsvFormatter`; test không cần mạng. Không tạo interface cho `CsvFormatter` vì chưa có định dạng thứ hai (YAGNI); `ReportSender` có interface vì nó là ranh giới hạ tầng.
::::

### Bài 2: contract test cho Liskov

**Đề:** interface `RateLimiter { boolean tryAcquire(String key); }` có hợp đồng: mỗi key được tối đa `limit` lần `true`; key chưa gặp bao giờ cũng hợp lệ (không ném exception). Viết một bộ kiểm tra hợp đồng chạy lại cho mọi cài đặt. Dùng nó bắt hai cài đặt vi phạm: `AlwaysAllow` (luôn `true`, "cho môi trường dev") và `RegisteredOnly` (ném exception với key chưa đăng ký).

::::deep[Lời giải Bài 2]
```java
import java.util.*;
import java.util.function.*;

public class Contract {
    /** Hợp đồng: mỗi key tối đa `limit` lần true (hậu điều kiện); key lạ hợp lệ (tiền điều kiện). */
    interface RateLimiter { boolean tryAcquire(String key); }

    static final class FixedWindow implements RateLimiter {
        private final int limit; private final Map<String, Integer> used = new HashMap<>();
        FixedWindow(int limit) { this.limit = limit; }
        public boolean tryAcquire(String key) { return used.merge(key, 1, Integer::sum) <= limit; }
    }

    static final class AlwaysAllow implements RateLimiter {          // làm yếu hậu điều kiện
        public boolean tryAcquire(String key) { return true; }
    }

    static final class RegisteredOnly implements RateLimiter {       // làm mạnh tiền điều kiện
        private final RateLimiter inner; private final Set<String> known;
        RegisteredOnly(RateLimiter inner, Set<String> known) { this.inner = inner; this.known = known; }
        public boolean tryAcquire(String key) {
            if (!known.contains(key)) throw new IllegalArgumentException("unknown key " + key);
            return inner.tryAcquire(key);
        }
    }

    /** Một bộ kiểm tra, chạy cho MỌI cài đặt: đó là cách biến LSP thành thứ CI kiểm được. */
    static List<String> verify(IntFunction<RateLimiter> factory) {
        List<String> broken = new ArrayList<>();
        int limit = 3;
        RateLimiter rl = factory.apply(limit);
        int granted = 0;
        try {
            for (int i = 0; i < 10; i++) if (rl.tryAcquire("user-1")) granted++;
        } catch (RuntimeException e) {
            broken.add("ném " + e.getClass().getSimpleName() + " với key hợp lệ");
        }
        if (granted > limit) broken.add("cho " + granted + " lần, vượt limit " + limit);
        try {
            factory.apply(limit).tryAcquire("never-seen");
        } catch (RuntimeException e) {
            broken.add("key lạ ném " + e.getClass().getSimpleName());
        }
        return broken;
    }

    public static void main(String[] args) {
        Map<String, IntFunction<RateLimiter>> impls = new LinkedHashMap<>();
        impls.put("FixedWindow", FixedWindow::new);
        impls.put("AlwaysAllow", n -> new AlwaysAllow());
        impls.put("RegisteredOnly", n -> new RegisteredOnly(new FixedWindow(n), Set.of("user-1")));
        impls.forEach((name, f) -> {
            List<String> broken = verify(f);
            System.out.println(name + " -> " + (broken.isEmpty() ? "OK" : "VI PHẠM: " + broken));
        });
    }
}
```

```text
FixedWindow -> OK
AlwaysAllow -> VI PHẠM: [cho 10 lần, vượt limit 3]
RegisteredOnly -> VI PHẠM: [key lạ ném IllegalArgumentException]
```

Với JUnit 5, cùng ý tưởng viết thành một abstract test class (hoặc interface có `@Test` default method) với method trừu tượng `createLimiter(int limit)`; mỗi cài đặt có một lớp test con chỉ override method tạo. Thêm cài đặt mới (Redis, token bucket ở [rate limiting](/posts/rate-limiting-thuat-toan-va-redis)) là được kiểm hợp đồng ngay. Nếu thật sự cần "luôn cho qua" ở dev, đó là cấu hình (limit rất lớn), không phải một cài đặt nói dối hợp đồng.
::::

## Ghi nhớ

- [ ] SRP theo actor; đo bằng tên, ai yêu cầu, thay đổi cùng nhau, test.
- [ ] Tập biến thể mở: interface; tập đóng: sealed + `switch`.
- [ ] Liskov: tiền điều kiện không mạnh hơn, hậu điều kiện không yếu hơn, giữ bất biến; kiểm bằng contract test.
- [ ] Method rỗng hoặc `UnsupportedOperationException` là dấu hiệu interface to.
- [ ] DIP là hướng phụ thuộc, DI là lắp ráp; abstraction nằm ở package nghiệp vụ.
- [ ] Chưa có biến thể thứ hai thì chưa cần điểm mở rộng.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| reason to change | /ˈriː.zən tə tʃeɪndʒ/ | lý do thay đổi | "SRP means a class has one reason to change, one actor behind it." |
| cohesion | /koʊˈhiː.ʒən/ | độ gắn kết | "Splitting a cohesive class into ten pieces makes changes harder." |
| extension point | /ɪkˈsten.ʃən pɔɪnt/ | chỗ cắm biến thể mới | "I add an extension point once the second variant shows up." |
| precondition | /ˌpriː.kənˈdɪʃ.ən/ | tiền điều kiện | "A subtype must not strengthen the preconditions." |
| postcondition | /ˌpoʊst.kənˈdɪʃ.ən/ | hậu điều kiện | "Returning success without charging weakens the postcondition." |
| invariant | /ɪnˈver.i.ənt/ | điều luôn đúng | "The balance-never-negative invariant must hold for every subtype." |
| contract test | /ˈkɑːn.trækt test/ | test hợp đồng chạy cho mọi cài đặt | "Every implementation runs the same contract test suite." |
| role interface | /roʊl ˈɪn.t̬ɚ.feɪs/ | interface theo vai trò | "We split the fat interface into role interfaces per client." |
| high-level policy | /ˌhaɪ ˈlev.əl ˈpɑː.lə.si/ | quy tắc nghiệp vụ cấp cao | "The high-level policy owns the interface; infrastructure implements it." |
| over-engineering | /ˌoʊ.vɚ.en.dʒɪˈnɪr.ɪŋ/ | thiết kế quá mức cần | "An interface with one implementation is often over-engineering." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
