---
title: "SOLID theo vấn đề: năm cách giảm chi phí thay đổi và khi nào không cần"
description: "SOLID xếp theo vấn đề mỗi nguyên lý ngăn: một thay đổi kéo nhiều nhóm (SRP theo actor), thêm biến thể phải sửa code đang chạy (OCP, hay sealed + switch), cài đặt mới phá ngầm phía gọi (Liskov, kiểm bằng contract test), client dính method không dùng (ISP), nghiệp vụ dính hạ tầng (DIP khác DI); cái giá của việc áp quá tay và cách duyệt thiết kế AI đề xuất."
date: 2026-11-19
area: oop-design
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [solid, srp, liskov-substitution, dependency-inversion, oop-design]
---

:::summary
```mermaid
flowchart LR
  CHG["Yêu cầu thay đổi"] --> S["S: ai yêu cầu? tách theo actor"]
  CHG --> O["O: biến thể mới? thêm class"]
  O --> L["L: cài đặt mới giữ hợp đồng"]
  CHG --> I["I: client chỉ thấy method nó dùng"]
  CHG --> D["D: nghiệp vụ sở hữu interface"]
```

- SOLID là năm cách giảm **chi phí thay đổi**: mỗi nguyên lý ngăn một kiểu thay đổi lan rộng.
- **S**: một class chỉ có một **actor** yêu cầu nó đổi. **O**: biến thể mới là class mới.
- **L**: lớp con không đòi nhiều hơn, không hứa ít hơn; kiểm bằng **contract test**.
- **I**: interface nhỏ theo vai trò client. **D**: nghiệp vụ sở hữu interface, hạ tầng cài đặt.
- Bẫy hay gặp, cũng là thói quen của AI: thêm interface, factory khi chưa có biến thể thứ hai.

**Đọc tiếp nếu:** bạn sắp duyệt một refactor AI thêm sáu interface mới.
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

## 1. Vấn đề

Tài chính đổi chiết khấu VIP từ 10% xuống 8%. PR sửa `BookingReportService`, class vừa tính tiền, định dạng CSV, gửi mail. Người sửa tiện tay đổi thứ tự cột, job đối soát đọc sai cột suốt **2 ngày**.

## 2. Ý chính

Code khó đổi khi những thứ đổi vì **lý do khác nhau** bị buộc vào nhau.

| Vấn đề | Triệu chứng | Nguyên lý |
| --- | --- | --- |
| Một class phục vụ nhiều nhóm | `git log` xen kẽ "sửa chiết khấu" và "sửa định dạng" | **S**ingle Responsibility |
| Thêm biến thể phải sửa code đang chạy | `switch` theo loại lặp ở nhiều nơi | **O**pen/Closed |
| Cài đặt mới phá ngầm phía gọi | phía gọi phải `instanceof` một lớp con | **L**iskov Substitution |
| Client dính method không dùng | mock mười method để test một | **I**nterface Segregation |
| Nghiệp vụ dính hạ tầng | test quy tắc giá phải bật database | **D**ependency Inversion |

### 2.1 Khi nào áp, khi nào không?

| Nguyên lý | Dùng khi | Không dùng khi |
| --- | --- | --- |
| S: tách theo actor | ticket cho class đến từ hai nhóm trở lên | các phần luôn sửa cùng nhau |
| O: điểm mở rộng | đã có biến thể thứ hai, sắp có thứ ba | mới một biến thể; tập đóng thì dùng sealed + `switch` |
| L: contract test | interface có từ hai cài đặt, kể cả fake | |
| I: role interface | client khác nhau dùng phần khác nhau | interface vốn nhỏ, một client |
| D: interface phía nghiệp vụ | ranh giới database, mail, HTTP, đồng hồ | logic thuần trong cùng module |

**Rule of three**: biến thể thứ ba mới rút điểm mở rộng.

### 2.2 Liskov và DIP hay bị hiểu sai ở đâu?

- **Liskov**: lớp con không được làm **mạnh thêm tiền điều kiện** (từ chối input cha nhận), không được làm **yếu đi hậu điều kiện** (báo thành công mà không làm).
- **DIP khác DI**: DIP nói interface đặt ở đâu, ai `import` ai. DI chỉ là cách lắp ráp.

## 3. Trong Java

S, O, D thường đi cùng nhau.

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

Ngôn ngữ khác: Go đặt interface nhỏ ở phía dùng; Python dùng `Protocol`.

::::deep[Đa hình hay sealed + `switch`?]
| Cách | Thêm dễ | Hợp khi |
| --- | --- | --- |
| Interface + nhiều class | **kiểu** mới | tập mở: cổng thanh toán, quy tắc giá |
| Sealed interface + `switch` | **thao tác** mới | tập đóng: `Success \| Declined \| Pending` |

Với sealed, compiler báo `switch` thiếu nhánh, nên không thể quên một chỗ. Đó không phải "vi phạm OCP" nguy hiểm.
::::

## 4. Làm việc với AI

**Giao cho AI:** liệt kê actor sau từng method từ `git log`, viết contract test.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi interface mới có ít nhất hai cài đặt, hoặc là ranh giới hạ tầng.
- [ ] Không có factory, `Abstract…` hay `I…` chỉ bọc một class.
- [ ] Một thay đổi điển hình chạm ít file hơn trước khi tách.
- [ ] Không lớp con nào ném `UnsupportedOperationException` hay "giả thành công".

## 5. Bài tập

### Bài 1: Hai cài đặt `RateLimiter` AI viết

Hợp đồng `RateLimiter { boolean tryAcquire(String key); }`: mỗi key tối đa `limit` lần `true`; key lạ vẫn hợp lệ. AI thêm `AlwaysAllow` (luôn `true`, "cho dev") và `RegisteredOnly` (ném exception với key chưa đăng ký, "an toàn hơn"). Cái nào vi phạm Liskov, ở quy tắc nào, test nào bắt được cả hai?

::::deep[Lời giải Bài 1]
Cả hai đều vi phạm. `AlwaysAllow` làm **yếu hậu điều kiện** (cho quá `limit`). `RegisteredOnly` làm **mạnh tiền điều kiện** (từ chối key lạ).

Bắt bằng **contract test**: một abstract test class có method `createLimiter(int limit)`, mỗi cài đặt một lớp con. Test gọi `tryAcquire` 10 lần với limit 3 và gọi với key lạ. Cần "luôn cho qua" ở dev thì dùng cấu hình limit lớn, không viết cài đặt nói dối hợp đồng.
::::

### Bài 2: Sự cố sau khi thêm loại khách

Team thêm `STAFF` vào enum `CustomerType`, mọi test xanh. 02:00 job báo cáo fail: `IllegalStateException: no policy for STAFF`, đã có 312 booking STAFF. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán**: thêm biến thể vào enum nhưng chưa có bean `DiscountPolicy` cho nó. Test không có booking STAFF nên vẫn xanh.
- **15 phút**: deploy policy cho STAFF (hoặc tạm không giảm giá nếu tài chính đồng ý), chạy lại job ngày hôm qua.
- **Sửa gốc**: kiểm lúc khởi động rằng mọi `CustomerType.values()` có đúng một policy; thêm test tham số hoá qua mọi giá trị enum. Tập đóng thì dùng `switch` expression không `default` để compiler bắt thiếu nhánh.
::::

## Tóm tắt

- Mỗi nguyên lý ngăn một kiểu thay đổi lan rộng.
- SRP theo actor, không theo "class chỉ làm một việc".
- Liskov: không làm mạnh thêm tiền điều kiện, không làm yếu đi hậu điều kiện; kiểm bằng contract test.
- DIP là hướng phụ thuộc, DI là cách lắp ráp.
- Interface chưa có biến thể thứ hai và không phải ranh giới hạ tầng thì bỏ.

Đọc thêm: [IoC và DI](/posts/ioc-va-dependency-injection).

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
