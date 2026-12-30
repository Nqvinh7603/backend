---
title: "Code dễ đọc cho người và AI: đặt tên, hàm và luồng điều khiển"
description: "Bạn nhờ AI đổi ngưỡng miễn phí vận chuyển, nó sửa hai file rồi báo xong, còn email gửi khách vẫn ghi số cũ. Đặt tên, chia hàm và gom quy tắc về một chỗ thế nào để người hay AI sửa sau bạn đều tìm ra đủ."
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
Code tốn tiền nhất lúc phải sửa, và người sửa chỉ tìm được những gì tên gọi dẫn họ tới. Đặt tên theo câu hỏi mà giá trị trả lời, để con số nghiệp vụ ở một chỗ, chặn ca hỏng ngay đầu hàm. Hai đoạn giống nhau nhưng đổi vì hai lý do khác nhau thì cứ để chúng giống nhau.
:::

::::sheet
### Mục tiêu của clean code
Clean code là code dễ hiểu và dễ thay đổi. Viết ẩu chỉ nhanh lúc đầu, về sau mỗi lần sửa sẽ tốn công hơn.

- Readable: người mới hiểu hàm không cần hỏi tác giả
- Maintainable: đổi một quy tắc chỉ sửa một chỗ
- Testable: test logic không cần DB, Kafka, đồng hồ thật
- Scalable: thêm người mà tốc độ không giảm

### Nguyên nhân làm code phức tạp
Theo John Ousterhout, code phức tạp vì có nhiều phụ thuộc và nhiều chỗ mơ hồ. Hậu quả tệ nhất là **unknown unknowns**, không biết mình đang bỏ sót gì.

```mermaid
flowchart TD
  C["Độ phức tạp"] --> D["Phụ thuộc"]
  C --> O["Mơ hồ"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Thiếu nhất quán"]
  I --> U["Unknown unknowns"]
```

### Đặt tên biến, hàm và class
Tên nên cho biết giá trị trả lời câu hỏi nào. Trong cả repo, mỗi khái niệm chỉ dùng một từ.

| Chưa rõ | Rõ |
| --- | --- |
| `checkScope()` trả boolean | `hasScope(token, "orders:write")` |
| `DiscountManager` | `DiscountCalculator` |
| `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| `strName`, `listUsers` | `name`, `users` |

### Hàm làm một việc theo CQS
Theo **CQS**, một method hoặc đổi trạng thái, hoặc trả lời, không làm cả hai. Riêng thao tác như `putIfAbsent` phải gộp để tránh race condition.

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

### Guard clause thay cho if lồng nhau
**Guard clause** kiểm tra trường hợp lỗi ở đầu hàm và ném exception nghiệp vụ. Luồng chính nằm ở cuối, không thụt lề.

```java
if (!user.active())
  throw new UserInactiveException(user.id());
if (seat.booked())
  throw new SeatAlreadyBookedException(seat.number());
return new Booking(user.id(), seat.number());
```

### Ghi nhớ
- DRY nói về trùng quy tắc, không nói về code trông giống nhau.
- Đặt tên nhất quán với repo quan trọng hơn chọn từ hay.
- Thêm biến thể bằng class ngang hàng với `sealed interface` và `record`.
- Mỗi hàm giữ một mức trừu tượng (SLAP).
### Điểm phỏng vấn
- CQS là gì? → Một method hoặc đổi trạng thái, hoặc trả lời, không làm cả hai.
- Khi nào gộp code trùng? → Đợi lần thứ ba, riêng quy tắc nghiệp vụ thì gộp ngay.
- Thêm loại câu SQL mới thế nào? → Thêm class ngang hàng, không kế thừa class cũ.
### Lỗi thường gặp
- Gộp code quá sớm, khiến hàm chung có nhiều tham số boolean.
- Viết `UpdateGenerator extends SelectGenerator`, sai nghĩa và vi phạm Liskov.
- Ném `RuntimeException` chung, nên client nhận 500 thay vì 409.
::::

Ngưỡng miễn phí vận chuyển 500.000 đồng được gõ thẳng vào controller, service tính giá và template email. Bạn nhờ AI hạ xuống 300.000, nó sửa hai file đang mở rồi báo xong. Hai tuần sau khách phàn nàn email vẫn ghi 500.000. Chỗ thứ ba chỉ là một con số, nên tìm theo tên không ra.

## Đặt tên hằng số thay cho magic number

**Đặt tên cho con số nghiệp vụ thì lần sau chỉ sửa một dòng, và tìm theo tên là ra mọi nơi dùng.**

```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;     // một chỗ, không lặp ở template
```

Template nhận giá trị qua tham số. John Ousterhout gọi việc đổi một quy tắc phải sửa nhiều file là change amplification. Tệ hơn là unknown unknowns: không biết mình đang sót gì, tới lúc khách phàn nàn.

| Loại trùng lặp | Khi nào gộp |
| --- | --- |
| Con số, quy tắc nghiệp vụ | Ngay lần thứ hai |
| Code chỉ trông giống nhau | Lần thứ ba |

Phí giao và phí hoàn hàng hôm nay cùng công thức, nhưng do marketing và kho đổi riêng. Gộp sớm thì hàm chung phải thêm tham số boolean để phục vụ cả hai.

## Đặt tên hàm boolean theo câu hỏi nó trả lời

**Tên hàm boolean là câu hỏi nó trả lời, và thân hàm chỉ trả lời, không đổi dữ liệu.**

```java
boolean hasStock(String sku, int qty) {                  // tên theo câu hỏi; query không đổi gì
    return stock.getOrDefault(sku, 0) >= qty;
}
```

`checkStock("A1", 3)` trả về `true` là còn hàng, hết hàng, hay đã giữ luôn 3 cái? Phải mở hàm ra mới biết.

- Trừ kho để ở `reserve`. Hàm hỏi mà cũng trừ kho thì gọi thêm một lần để ghi log là số tồn bị sai.
- Ngoại lệ là thao tác phải gộp cho an toàn giữa nhiều thread, như `putIfAbsent`.
- Repo dùng `find` thì đừng thêm `fetch` cho cùng một việc. AI viết theo mẫu trong repo, có hai mẫu thì nó dùng lẫn.

## Dùng guard clause thay cho if lồng nhau

**Kiểm tra trường hợp lỗi ngay đầu hàm thì người đọc không phải nhớ điều kiện nào khi tới việc chính.**

```java
public Booking createBooking(User user, Seat seat) {     // guard clause: chặn biên trước
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());        // happy path ở cuối, không thụt lề
}
```

Cách này gọi là guard clause. Với `if` lồng nhau, người đọc phải nhớ mọi điều kiện bên ngoài tới tận `else` cuối.

Đặt tên exception theo nghiệp vụ: `SeatAlreadyBookedException` đổi được thành 409 cho client, `RuntimeException` chung chỉ ra được 500.

## Chỉ tách hàm và thêm interface khi thật sự cần

**Tách hàm hay thêm interface đều bắt người đọc mở thêm chỗ, nên chỉ làm khi có dấu hiệu rõ.**

| Việc | Chưa cần | Nên làm |
| --- | --- | --- |
| Tách hàm | 60 dòng chạy thẳng, đọc một lượt là hiểu | Có comment kiểu `// bước 2`, hoặc lồng tới tầng ba |
| Thêm interface | Mới có một implementation | Có cái thứ hai thật |

Mỗi lần refactor, chạy test so kết quả bản cũ với bản mới, lý do có ở bài tập đầu tiên. Hàm lớn chưa có test thì xem [phần 2](https://steelreed.com/posts/clean-code-loi-boundary-va-refactor/).

## Bài tập

### Bài 1: Duyệt refactor hàm tính phí giao hàng

AI viết lại `feeNested` thành `shippingFee` và ghi trong PR: "Refactor thuần, không đổi hành vi". Tìm chỗ hành vi đã đổi, quyết định giữ hay bỏ, rồi viết lại mô tả PR.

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
Chạy cả hai hàm trên 40 tổ hợp (5 mức subtotal quanh ngưỡng, 2 quốc gia, thành viên hay không, express hay không) thì kết quả giống hệt.

Chỗ đổi là giỏ null: bản cũ trả `-1`, bản mới ném `NullPointerException`. Nên giữ cách mới, vì sớm muộn sẽ có người cộng `-1` vào tổng tiền. Nhưng mô tả PR thì sai. Viết rõ "giỏ null giờ ném NPE thay vì trả -1", và để thay đổi này ở commit riêng, tách khỏi commit chỉ refactor.
::::

### Bài 2: Chọn kế thừa hay sealed interface cho bộ sinh SQL

Bộ sinh SQL có class sinh `SELECT`, giờ cần thêm `UPDATE`. AI đưa hai phương án: (A) `UpdateGenerator extends SelectGenerator`; (B) `sealed interface SqlStatement` với các `record` anh em `Select`, `Update`. Bạn chọn cái nào, vì sao, và khi nào nên dùng interface mở thay cho `sealed`?

::::deep[Lời giải Bài 2]
Chọn B. Phương án A nói rằng UPDATE là một loại SELECT, sai ngay từ nghĩa, và `UpdateGenerator` thừa hưởng cả những method không áp dụng cho nó. Với B, thêm `Insert` vào `permits` là compiler chỉ ra mọi `switch` còn thiếu nhánh.

Dùng interface mở khi người khác cần thêm loại mới mà không sửa code của bạn, ví dụ plugin hay thư viện. Đổi lại, compiler không còn kiểm đủ nhánh, nên mỗi loại phải tự mang hành vi của nó qua method của interface.
::::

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
