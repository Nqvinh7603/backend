---
title: "SOLID theo vấn đề: năm cách giảm chi phí thay đổi và khi nào không cần"
description: "Tài chính đổi chiết khấu VIP từ 10% xuống 8%, và job đối soát đọc sai cột suốt hai ngày. Từ class báo cáo đó đi qua năm nguyên lý SOLID, mỗi cái ngăn một kiểu thay đổi lan rộng, và lúc nào áp vào chỉ thêm việc."
date: 2026-11-19
area: oop-design
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [solid, srp, liskov-substitution, dependency-inversion, oop-design]
---

:::summary
SOLID là năm cách giữ cho một thay đổi không lan sang chỗ không liên quan. Tách class theo người yêu cầu nó đổi, thêm biến thể bằng class mới, và để phía nghiệp vụ giữ interface. Chưa có biến thể thứ hai thì khoan thêm interface.
:::

::::sheet
### Mục đích của năm nguyên lý SOLID
SOLID là năm nguyên lý giúp một thay đổi nghiệp vụ không lan sang chỗ không liên quan, nên mỗi lần đổi bạn sửa ít file và ít test hơn.

| Chữ | Ý chính |
| --- | --- |
| S, O | Mỗi class phục vụ một actor; thêm biến thể bằng class mới |
| L | Lớp con giữ hợp đồng của lớp cha |
| I, D | Chia interface theo nơi dùng; nghiệp vụ sở hữu interface |

### Single Responsibility: mỗi class phục vụ một actor
**Actor** là một nhóm người có thể yêu cầu class thay đổi. Class báo cáo vừa tính tiền cho tài chính, vừa dựng CSV cho vận hành, nên cần tách ra.

```mermaid
flowchart TD
  J["DailyReportJob: điều phối"] --> R["RevenueCalculator: tài chính"]
  J --> C["CsvFormatter: vận hành"]
  J --> S["ReportSender: gửi mail"]
```

### Open/Closed: thêm biến thể bằng class mới
Để thêm loại khách STAFF giảm 30%, bạn viết một class mới implement `DiscountPolicy`, còn `RevenueCalculator` không phải sửa.

```java
interface DiscountPolicy {
  boolean supports(CustomerType type);
  BigDecimal apply(BigDecimal amount);
}
// Spring inject List<DiscountPolicy>
```

### Liskov Substitution: lớp con giữ hợp đồng của lớp cha
Code chạy đúng với kiểu cha thì phải chạy đúng với mọi kiểu con. Compiler chỉ kiểm chữ ký method, nên phần hành vi phải kiểm bằng **contract test**.

- Lớp con không đòi đầu vào chặt hơn lớp cha.
- Lớp con không bảo đảm kết quả ít hơn lớp cha.
- Điều luôn đúng ở lớp cha vẫn đúng ở lớp con.
- Lớp con không ném exception mà phía gọi không ngờ tới.

### Interface Segregation và Dependency Inversion
Interface Segregation yêu cầu phía gọi chỉ thấy những method nó dùng. Dependency Inversion đặt interface như `ReportSender` ở package nghiệp vụ, còn hạ tầng implement nó.

| Khái niệm | Trả lời câu hỏi |
| --- | --- |
| DIP | Interface đặt ở đâu, ai import ai |
| IoC | Ai điều khiển luồng chạy |
| DI | Object lấy dependency bằng cách nào |

### Khi nào không nên áp dụng SOLID
Áp SOLID cho thay đổi chưa chắc xảy ra chỉ làm code thêm class. Hãy đếm xem lần đổi tiếp theo phải sửa mấy file.

- Interface chỉ có một cài đặt thường thừa, trừ chỗ giáp hạ tầng.
- Nên đợi biến thể thứ ba rồi mới tạo điểm mở rộng.
- Mười class luôn phải sửa cùng nhau thì nên gộp lại.

### Ghi nhớ
- S: tách class theo người yêu cầu thay đổi.
- O: tập biến thể đã đóng thì dùng sealed interface với `switch`.
- I: method ném `UnsupportedOperationException` là dấu hiệu vi phạm.
- D: interface thuộc về package nghiệp vụ.
### Điểm phỏng vấn
- Trách nhiệm trong SRP là gì? → Một actor có thể yêu cầu class thay đổi.
- DIP khác DI thế nào? → DIP quy định package nào import package nào, DI là cách đưa object vào class.
- Ví dụ vi phạm LSP là gì? → Lớp con ném exception với đầu vào mà lớp cha vẫn nhận.
### Lỗi thường gặp
- Tạo interface và factory "để sau này mở rộng" khi chỉ có một cài đặt.
- Interface của nghiệp vụ lại trả về `Page<BookingEntity>` của Spring Data.
- Tách microservice chỉ vì muốn theo SRP.
::::

Tài chính nhờ đổi chiết khấu khách VIP từ 10% xuống 8%. Dev mở `BookingReportService`, class vừa tính tiền, vừa dựng file CSV, vừa gửi mail, sửa xong thì tiện tay xếp lại thứ tự cột. Chiết khấu tính đúng, nhưng job đối soát đọc CSV theo vị trí cột, và nó đọc nhầm cột suốt hai ngày.

## SRP, Open/Closed và Dependency Inversion trong class báo cáo

**Mỗi nhóm người có quyền yêu cầu thay đổi thì có một class riêng, và class gọi chúng chỉ điều phối.**

```java
// O: thêm loại khách = thêm một class, RevenueCalculator không đổi
interface DiscountPolicy {
    boolean supports(CustomerType type);
    BigDecimal apply(BigDecimal amount);
}

// D: package booking.domain sở hữu interface; booking.infra.mail cài đặt
public interface ReportSender { void send(String to, String body); }

// S: mỗi class một actor; job chỉ điều phối
final class DailyReportJob {
    private final RevenueCalculator calculator; // tài chính
    private final CsvFormatter formatter;       // vận hành
    private final ReportSender sender;          // hạ tầng
    void run(List<Booking> bookings) {
        sender.send("finance@hotel.vn", formatter.format(calculator.net(bookings)));
    }
}
// VIP 2.000.000 -> 1.800.000; test không cần SMTP
```

| Nguyên lý | Trong đoạn code | Được gì |
| --- | --- | --- |
| S (Single Responsibility) | Tài chính, vận hành, gửi mail tách riêng | Đổi chiết khấu không phải mở `CsvFormatter` |
| O (Open/Closed) | `DiscountPolicy` | Khách nhân viên giảm 30% là một class mới, `RevenueCalculator` giữ nguyên |
| D (Dependency Inversion) | `ReportSender` nằm ở package nghiệp vụ | Test tính tiền không cần SMTP |

Tập biến thể đã đóng, như `Success`, `Declined`, `Pending`, thì mình chọn sealed interface với `switch`: phải sửa code cũ, nhưng compiler chỉ ra từng chỗ thiếu nhánh.

Dependency Inversion quy định package nào import package nào. Dependency Injection là cách Spring đưa object vào, xem [IoC và DI](https://steelreed.com/posts/ioc-va-dependency-injection/).

## Liskov Substitution: cài đặt mới phải giữ đúng hợp đồng

**Compiler chỉ kiểm chữ ký, nên cần test để chắc cài đặt mới giữ đúng điều interface đã hứa.**

Một cổng thanh toán giả trả "thành công" mà không trừ đồng nào vẫn biên dịch được. Chữ L (Liskov Substitution) cấm cài đặt mới:

- Đòi đầu vào chặt hơn hợp đồng (tiền điều kiện), như từ chối input mà lớp cha vẫn nhận.
- Bảo đảm kết quả ít hơn hợp đồng (hậu điều kiện).

Phía gọi phải dùng `instanceof` cho riêng một lớp con là hợp đồng đã vỡ. Hãy viết một bộ test cho interface rồi chạy với mọi cài đặt, kể cả bản fake, gọi là contract test.

## Interface Segregation: chia interface theo nơi sử dụng

**Code chỉ đọc dữ liệu thì nên nhận interface chỉ có các method đọc.**

Hai dấu hiệu cần chia interface, theo chữ I (Interface Segregation):

- Bạn cần một method mà bản giả viết tay cho test phải cài đủ cả mười.
- Class ném `UnsupportedOperationException` ở những method nó không làm được.

Interface đã nhỏ và chỉ một nơi dùng thì không cần chia.

## Khi nào không nên áp dụng SOLID

**Refactor xong mà lần đổi tiếp theo phải sửa nhiều file hơn trước thì code đã khó sửa hơn.**

Nhờ AI "refactor theo SOLID", bạn dễ nhận về sáu interface và một factory quanh một class vốn ổn. Khi duyệt, hãy đếm số file phải sửa nếu đổi chiết khấu lần nữa.

| Trường hợp | Nên làm |
| --- | --- |
| Interface chỉ có một cài đặt | Bỏ, trừ chỗ giáp database, mail, HTTP, đồng hồ, vì test cần bản thay thế |
| Muốn thêm điểm mở rộng | Đợi biến thể thứ ba, hoặc thứ hai nếu cái thứ ba đã có kế hoạch |
| Mười class luôn phải sửa cùng nhau | Gộp lại |

## Bài tập

### Bài 1: Tìm vi phạm Liskov trong hai cài đặt `RateLimiter`

Hợp đồng của `RateLimiter { boolean tryAcquire(String key); }`: mỗi key được tối đa `limit` lần `true`, key lạ vẫn hợp lệ. AI thêm `AlwaysAllow` (luôn `true`, "cho dev") và `RegisteredOnly` (ném exception với key chưa đăng ký, "an toàn hơn"). Cái nào vi phạm Liskov, vi phạm ở đâu, và test nào bắt được?

::::deep[Lời giải Bài 1]
Cả hai đều vi phạm. `AlwaysAllow` cho qua quá `limit`, tức là làm yếu hậu điều kiện. `RegisteredOnly` từ chối key lạ, tức là làm mạnh thêm tiền điều kiện.

Viết một abstract test class có method `createLimiter(int limit)`, mỗi cài đặt một lớp con. Test gọi `tryAcquire` 10 lần với limit 3, rồi gọi với một key lạ. Môi trường dev cần "luôn cho qua" thì cấu hình limit thật lớn, đừng viết một cài đặt làm trái hợp đồng.
::::

### Bài 2: Thiếu `DiscountPolicy` sau khi thêm `STAFF` vào enum

Team thêm `STAFF` vào enum `CustomerType`, mọi test xanh. 02:00 job báo cáo chết với `IllegalStateException: no policy for STAFF`, lúc đó đã có 312 booking STAFF. Chuyện gì xảy ra, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Enum có thêm giá trị mà chưa có bean `DiscountPolicy` nào nhận nó. Không test nào có booking STAFF nên vẫn xanh.

Trong 15 phút đầu, deploy policy cho STAFF, hoặc tạm không giảm giá nếu tài chính đồng ý, rồi chạy lại job của ngày hôm qua.

Sửa gốc: lúc khởi động, kiểm mỗi giá trị trong `CustomerType.values()` có đúng một policy, và thêm test chạy qua mọi giá trị của enum. Nếu tập loại khách là đóng thì dùng `switch` expression không có `default`, compiler sẽ bắt chỗ thiếu.
::::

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
