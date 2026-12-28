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

Tài chính nhờ đổi chiết khấu khách VIP từ 10% xuống 8%. Dev mở `BookingReportService`, class vừa tính tiền, vừa dựng file CSV, vừa gửi mail. Sửa xong con số, tiện đang mở file, bạn ấy xếp lại thứ tự cột cho dễ nhìn.

Chiết khấu tính đúng. Nhưng job đối soát đọc CSV theo vị trí cột, và nó đọc nhầm cột suốt hai ngày.

## Hỏi xem ai yêu cầu đổi

Chạy `git log` trên file đó sẽ thấy commit "sửa chiết khấu" của tài chính nằm xen với "sửa định dạng" của vận hành. Hai nhóm người, hai lý do, cùng một class.

Chữ S (Single Responsibility) hay được dạy là "class chỉ làm một việc", rồi người ta chẻ tới từng method. Câu dễ dùng hơn là: ai có quyền yêu cầu class này thay đổi? Mỗi nhóm một class, và class gọi chúng chỉ điều phối.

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

Giờ PR đổi chiết khấu không có lý do gì để mở `CsvFormatter`. Cũng đoạn code này đã có sẵn hai chữ nữa.

Chữ O (Open/Closed) nằm ở `DiscountPolicy`. Thêm loại khách nhân viên giảm 30% là viết một class mới, `RevenueCalculator` đang chạy ổn thì để yên. Nếu tập biến thể đã đóng, ví dụ kết quả thanh toán chỉ có `Success`, `Declined`, `Pending`, mình lại chọn sealed interface với `switch`. Thêm loại thứ tư, compiler chỉ ra từng chỗ còn thiếu nhánh. Phải sửa code cũ thật, nhưng không sót được chỗ nào.

Chữ D (Dependency Inversion) nằm ở chỗ đặt `ReportSender`. Interface ở package nghiệp vụ, phần gửi mail ở ngoài implement nó, nên test tính tiền không cần SMTP. Nó nói về chuyện ai import ai, còn Dependency Injection là cách Spring đưa object vào. Hai chuyện đó khác nhau, xem [IoC và DI](https://steelreed.com/posts/ioc-va-dependency-injection/).

## Cài đặt mới giữ lời hứa cũ

Có interface rồi sẽ có người viết cài đặt thứ hai, và compiler chỉ kiểm được chữ ký. Một cổng thanh toán giả trả "thành công" mà không trừ đồng nào vẫn biên dịch ngon lành. Một lớp con từ chối input mà lớp cha vẫn nhận cũng vậy.

Chữ L (Liskov Substitution) cấm hai kiểu đó: không được đòi hỏi nhiều hơn, không được hứa ít hơn. Khi phía gọi bắt đầu có `instanceof` để né riêng một lớp con thì lời hứa đã vỡ rồi. Cách giữ là viết một bộ test cho interface rồi bắt mọi cài đặt chạy qua, kể cả bản fake dùng trong test. Bộ đó gọi là contract test.

## Mock mười method để test một

Bạn cần đúng một method, mà interface có mười, nên phải mock cả mười. Hoặc một class ném `UnsupportedOperationException` ở những method nó không làm được. Chữ I (Interface Segregation) bảo hãy chia interface theo người dùng nó: bên chỉ đọc thì nhận interface chỉ có phần đọc. Interface vốn đã nhỏ và chỉ một nơi dùng thì thôi.

## Khi nào thì dừng

Nhờ AI "refactor theo SOLID", bạn rất dễ nhận về sáu interface và một factory bọc quanh một class vốn chẳng sao. Khi duyệt, mình thử hỏi: nếu tuần sau tài chính lại đổi chiết khấu thì chạm mấy file? Nhiều hơn trước thì refactor đó làm mọi thứ tệ đi.

Interface chỉ có một cài đặt thường bỏ được. Ngoại lệ là chỗ giáp với database, mail, HTTP hay đồng hồ, vì ở đó test cần bản thay thế. Điểm mở rộng thì đợi biến thể thứ ba, hoặc thứ hai nếu cái thứ ba đã nằm trong kế hoạch. Và nếu mười class lần nào cũng phải sửa cùng nhau, gộp chúng lại còn dễ sống hơn.

## Bài tập

### Bài 1: Hai cài đặt `RateLimiter` AI viết

Hợp đồng của `RateLimiter { boolean tryAcquire(String key); }`: mỗi key được tối đa `limit` lần `true`, key lạ vẫn hợp lệ. AI thêm `AlwaysAllow` (luôn `true`, "cho dev") và `RegisteredOnly` (ném exception với key chưa đăng ký, "an toàn hơn"). Cái nào vi phạm Liskov, vi phạm ở đâu, và test nào bắt được?

::::deep[Lời giải Bài 1]
Cả hai. `AlwaysAllow` hứa ít hơn: nó cho qua quá `limit`, tức là làm yếu hậu điều kiện. `RegisteredOnly` đòi nhiều hơn: nó từ chối key lạ, tức là làm mạnh thêm tiền điều kiện.

Viết một abstract test class có method `createLimiter(int limit)`, mỗi cài đặt một lớp con. Test gọi `tryAcquire` 10 lần với limit 3, rồi gọi với một key lạ. Môi trường dev cần "luôn cho qua" thì cấu hình limit thật lớn, đừng viết một cài đặt nói sai về mình.
::::

### Bài 2: Sự cố sau khi thêm loại khách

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
