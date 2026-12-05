---
title: "Code dễ đọc cho người và AI: đặt tên, hàm và luồng điều khiển"
description: "Vì sao độ dễ đọc quyết định chi phí thay đổi khi người đọc code gồm cả đồng nghiệp lẫn AI agent: độ phức tạp theo Ousterhout, đặt tên theo câu hỏi, hàm làm một việc, luồng phẳng, và cách duyệt refactor do AI viết."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [clean-code, readability, naming, guard-clause, cognitive-complexity, single-responsibility]
---

> Cụm bài **Clean code**: **1. Code dễ đọc cho người và AI** · [2. Xử lý lỗi, boundary và refactor](/posts/clean-code-loi-boundary-va-refactor)

:::summary
```mermaid
flowchart TD
  C["Tên rõ, hàm một việc,<br/>luồng phẳng"] --> H["Người<br/>hiểu đúng"]
  C --> A["AI<br/>đoán đúng"]
  H --> K["Sửa đúng một chỗ"]
  A --> K
```

- Code được đọc nhiều hơn viết; người đọc giờ có cả AI agent, vốn đoán phần không thấy từ tên.
- Code dễ đọc là code **dễ hiểu** và **dễ thay đổi**; code bẩn chỉ rẻ vài tuần đầu.
- Độ phức tạp sinh từ phụ thuộc và mơ hồ; triệu chứng tệ nhất là unknown unknowns.
- Tên trả lời một câu hỏi (`hasScope`, không phải `checkScope`); hàm làm một việc; guard clause làm phẳng luồng.
- Nhất quán và để compiler, linter tự kiểm quan trọng hơn quy tắc chỉ nằm trong đầu.

**Đọc tiếp nếu:** team bạn dùng AI viết hoặc review code, hoặc PR hay bị hỏi "hàm này làm gì".
:::

::::sheet
### Clean code để làm gì
Clean code là code **dễ hiểu** và **dễ thay đổi**. Code bẩn chỉ rẻ vài tuần đầu, sau đó chi phí mỗi thay đổi tăng gần hàm mũ.

- **Readable**: người mới hiểu hàm không cần hỏi tác giả
- **Maintainable**: sửa một quy tắc chỉ đụng một chỗ
- **Testable**: test logic không cần DB, Kafka, đồng hồ
- **Scalable**: thêm người mà tốc độ không giảm

### Gốc của code bẩn
Theo Ousterhout, **độ phức tạp** sinh từ phụ thuộc và mơ hồ, lộ qua ba triệu chứng. Tệ nhất là **unknown unknowns**: không biết mình cần biết gì.

```mermaid
flowchart TD
  C["Độ phức tạp"] --> D["Phụ thuộc"]
  C --> O["Mơ hồ"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Thiếu nhất quán"]
  I --> U["Unknown unknowns"]
```

### Đặt tên
Tên là tài liệu ai cũng đọc. Đặt **theo câu hỏi** mà giá trị trả lời, và **một khái niệm một từ**.

| Tồi | Tốt |
| --- | --- |
| `checkScope()` trả boolean | `hasScope(token, "orders:write")` |
| `DiscountManager` | `DiscountCalculator` |
| `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| `strName`, `listUsers` | `name`, `users` |

### Hàm làm một việc
Theo **CQS**, method hoặc đổi trạng thái (command), hoặc trả lời (query), không cả hai. Primitive đồng thời như `putIfAbsent` cố ý gộp để tránh race.

```java
boolean hasStock(String sku, int qty) {
  return stock.getOrDefault(sku, 0) >= qty;
}
void reserve(String sku, int qty) {
  int left = stock.getOrDefault(sku, 0);
  if (left < qty) throw new IllegalStateException(
      "Not enough stock for " + sku);
  stock.put(sku, left - qty);
}
```

### Làm phẳng luồng điều khiển
**Guard clause** chặn trường hợp biên ở đầu hàm, happy path nằm cuối không thụt lề. Ném exception theo domain.

```java
if (!user.active())
  throw new UserInactiveException(user.id());
if (seat.booked())
  throw new SeatAlreadyBookedException(seat.number());
return new Booking(user.id(), seat.number());
```

### Ghi nhớ
- DRY là về tri thức, không về ký tự.
- Nhất quán quan trọng hơn "đúng nhất".
- Thêm biến thể bằng class anh em: `sealed interface` + `record`.
- Mỗi hàm giữ một mức trừu tượng (SLAP).
### Điểm phỏng vấn
- CQS là gì? → Method hoặc đổi trạng thái, hoặc trả lời, không cả hai.
- Khi nào gộp code trùng? → Rule of three; hằng số nghiệp vụ gộp ngay.
- Thêm loại SQL mới thế nào? → Thêm class anh em, không kế thừa class cũ.
### Lỗi thường gặp
- Gộp quá sớm: abstraction sai mọc đầy cờ boolean.
- `UpdateGenerator extends SelectGenerator`: sai nghĩa, phá Liskov.
- Guard clause ném `RuntimeException` chung: không trả được 409 đúng.
::::

## 1. Vấn đề

Ngưỡng miễn phí vận chuyển `500_000` viết cứng ở controller, service tính giá và template email. Bạn nhờ AI đổi thành 300.000; nó sửa hai file đã mở và báo xong. Hai tuần sau khách phàn nàn email vẫn ghi ngưỡng cũ.

## 2. Ý chính

Chi phí của code nằm ở **lúc sửa**: người sửa (hay agent) phải tìm đủ mọi chỗ liên quan. Theo John Ousterhout, độ phức tạp sinh từ **phụ thuộc** (một đoạn không sửa được độc lập) và **mơ hồ** (thông tin quan trọng bị giấu).

| Triệu chứng | Với người đọc | Với AI agent |
| --- | --- | --- |
| **Change amplification** (sửa một, đụng nhiều) | đổi ngưỡng phải sửa ba file | sửa chỗ nó thấy, bỏ sót chỗ không thấy |
| **Cognitive load** (phải nhớ quá nhiều) | thứ tự gọi, cờ nào bật, field nào null | phải nạp nhiều file vào context |
| **Unknown unknowns** (không biết mình cần biết gì) | hai tuần sau mới thấy chỗ sót | không tên hay kiểu nào dẫn tới chỗ đó |

Agent tìm code bằng tìm kiếm chữ và đọc theo tên. Một khái niệm hai cách gọi (`findBy`, `getBy`) thì nó chép theo chỗ gặp trước, nên **nhất quán quan trọng hơn "đúng nhất"**.

### 2.1 Khi nào không nên theo quy tắc?

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tách hàm | có comment `// bước 2` chia khúc, lồng sâu | hàm 60 dòng tuần tự, không lồng, đã dễ đọc |
| Gộp code trùng (DRY) | hằng số, quy tắc nghiệp vụ: gộp ngay | hai đoạn giống nhau nhưng đổi vì hai lý do; chờ lần thứ ba |
| Interface, abstraction | đã có hai implementation thật | "để sau này mở rộng" |
| `sealed interface` + `record` | tập biến thể cố định do bạn sở hữu | plugin do người khác mở rộng |

## 3. Trong Java

```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;     // một chỗ, không lặp ở template

boolean hasStock(String sku, int qty) {                  // tên theo câu hỏi; query không đổi gì
    return stock.getOrDefault(sku, 0) >= qty;
}

public Booking createBooking(User user, Seat seat) {     // guard clause: chặn biên trước
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());        // happy path ở cuối, không thụt lề
}
```


Ngôn ngữ khác: Go dùng `if err != nil { return err }` làm guard clause; TypeScript dùng discriminated union thay `sealed`.

## 4. Làm việc với AI

**Giao cho AI:** đề xuất vài tên để bạn chọn, tách hàm dài, viết test so sánh cũ với mới trước khi refactor.

**Tự kiểm trong code AI viết:**

- [ ] Tên mới nói được `true` nghĩa là gì, và dùng từ vựng sẵn có (`find`, không thêm `fetch`).
- [ ] Hằng số nghiệp vụ không còn lặp: tìm giá trị cũ trên cả repo.
- [ ] PR ghi "chỉ refactor" thì hành vi giữ nguyên; có phép so sánh tự động cũ với mới.

## 5. Bài tập

### Bài 1: Duyệt một refactor "không đổi hành vi"

AI refactor hàm `feeNested` thành `shippingFee`, mô tả PR: "Refactor thuần, không đổi hành vi". Tìm chỗ hành vi đổi, quyết định giữ hay bỏ, viết lại mô tả PR.

```java
static long feeNested(Cart c) {                 // bản cũ
    long fee = 0;
    if (c != null) {
        if (c.country().equals("VN")) {
            if (c.subtotal() >= 500_000) fee = 0;
            else { if (c.member()) fee = 15_000; else fee = 30_000; }
            if (c.express()) fee = fee + 20_000;
        } else { fee = 200_000; if (c.express()) fee = fee + 100_000; }
    } else { fee = -1; }
    return fee;
}

static long shippingFee(Cart cart) {            // bản AI viết
    Objects.requireNonNull(cart, "cart");
    if (!cart.country().equals("VN")) return 200_000 + (cart.express() ? 100_000 : 0);
    long base = cart.subtotal() >= FREE_SHIPPING_THRESHOLD ? 0 : (cart.member() ? 15_000 : 30_000);
    return base + (cart.express() ? 20_000 : 0);
}
```

::::deep[Lời giải Bài 1]
Chạy cả hai hàm trên 40 tổ hợp (5 mức subtotal quanh ngưỡng, 2 quốc gia, thành viên hay không, express hay không): giống hệt.

Có **một thay đổi hành vi**: giỏ null giờ ném `NullPointerException` thay vì trả `-1`. Nên giữ, vì `-1` cho phí là bug chờ xảy ra (ai đó cộng nó vào tổng tiền). Nhưng mô tả PR sai: ghi rõ "giỏ null giờ ném NPE thay vì trả -1", và tách commit riêng khỏi commit "chỉ refactor".
::::

### Bài 2: Chọn giữa hai thiết kế

Bộ sinh SQL có class sinh `SELECT`, giờ cần thêm `UPDATE`. AI đưa hai phương án: (A) `UpdateGenerator extends SelectGenerator`; (B) `sealed interface SqlStatement` với các `record` anh em `Select`, `Update`. Chọn, giải thích, nêu khi nào nên dùng interface mở thay `sealed`.

::::deep[Lời giải Bài 2]
Chọn **B**. (A) nói "UPDATE **là một** SELECT": sai nghĩa, phá Liskov, và `UpdateGenerator` thừa kế những method không áp dụng. Với (B), thêm `Insert` vào `permits` thì compiler chỉ ra mọi `switch` thiếu nhánh.

Dùng interface mở khi **người khác** cần thêm loại mới (plugin, thư viện) mà không sửa code của bạn. Đổi lại, không còn compiler kiểm đủ nhánh: mỗi loại phải tự mang hành vi của nó qua method của interface.
::::

## Tóm tắt

- Code dễ đọc để giảm chi phí thay đổi, cho cả người lẫn AI.
- Ba triệu chứng: change amplification, cognitive load, unknown unknowns.
- Nhất quán hơn "đúng nhất"; boolean đặt tên theo câu hỏi.
- Hằng số nghiệp vụ gộp ngay; code trùng khác thì chờ lần thứ ba.
- Duyệt refactor của AI: tìm mọi thay đổi hành vi, đòi phép so sánh cũ với mới.

Đọc thêm: [Xử lý lỗi, boundary và refactor](/posts/clean-code-loi-boundary-va-refactor).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| code smell | /kəʊd smel/ | dấu hiệu code có vấn đề | "A boolean parameter that switches behaviour is a code smell." |
| cognitive load | /ˈkɒɡnətɪv ləʊd/ | gánh nặng nhận thức | "Deep nesting adds cognitive load." |
| change amplification | /tʃeɪndʒ ˌæmplɪfɪˈkeɪʃn/ | một thay đổi kéo theo sửa nhiều nơi | "Hard-coding the threshold in three places caused change amplification." |
| unknown unknowns | /ʌnˈnəʊn ʌnˈnəʊnz/ | điều không biết là mình không biết | "Inconsistent conventions create unknown unknowns." |
| guard clause | /ɡɑːd klɔːz/ | mệnh đề chặn đầu hàm | "Guard clauses keep the happy path out of an else block." |
| pure function | /pjʊə ˈfʌŋkʃn/ | hàm thuần | "Pricing lives in pure functions, so the tests need no mocks." |
| command-query separation | /kəˈmɑːnd ˈkwɪəri ˌsepəˈreɪʃn/ | tách lệnh và truy vấn | "This method breaks command-query separation: it reads like a check but mutates stock." |
| wrong abstraction | /rɒŋ æbˈstrækʃn/ | trừu tượng hoá sai | "Duplication is cheaper than the wrong abstraction." |
| over-engineering | /ˌəʊvər ˌendʒɪˈnɪərɪŋ/ | thiết kế quá mức cần | "An interface with one implementation 'just in case' is over-engineering." |
| sealed interface | /siːld ˈɪntəfeɪs/ | interface giới hạn lớp cài đặt | "A sealed interface lets the compiler check that my switch covers every case." |
