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

Ngưỡng miễn phí vận chuyển là 500.000 đồng, và con số đó được gõ thẳng vào ba nơi: controller, service tính giá, template email. Bạn nhờ AI hạ xuống 300.000. Nó sửa hai file đang mở rồi báo xong. Hai tuần sau khách phàn nàn: email vẫn ghi 500.000.

Một bạn mới vào team cũng dễ sót đúng chỗ đó. Người hay AI đều tìm nơi cần sửa bằng cách gõ chữ vào ô tìm kiếm rồi đọc theo tên. Chỗ thứ ba không có tên, chỉ là một con số nằm giữa câu HTML, nên chẳng có gì dẫn ai tới nó.

## Cho con số một cái tên

```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;     // một chỗ, không lặp ở template
```

Template email nhận giá trị này qua tham số. Lần sau chỉ đổi một dòng, và tìm theo tên là ra mọi nơi đang dùng.

John Ousterhout có hai từ hay cho chuyện này. Đổi một ý mà phải chạm nhiều file là change amplification, mệt nhưng còn thấy được. Không biết là mình đang thiếu gì thì gọi là unknown unknowns, và nó tệ hơn nhiều, vì tới lúc khách gọi bạn mới hay.

Con số và quy tắc nghiệp vụ thì gom ngay khi thấy nó xuất hiện lần thứ hai. Hai đoạn code trông giống nhau lại là chuyện khác. Phí giao và phí hoàn hàng hôm nay cùng một công thức, nhưng một bên do marketing đổi, bên kia do kho đổi. Gộp sớm thì ít lâu sau hàm chung mọc ra mấy tham số boolean để chiều cả hai. Với loại đó mình đợi tới lần thứ ba.

## Đọc tên là biết true nghĩa là gì

`checkStock("A1", 3)` trả về `true`. Còn hàng, hay hết hàng? Hay nó vừa giữ luôn 3 cái cho mình? Phải mở ra mới biết. Đặt tên theo câu hỏi thì khỏi mở:

```java
boolean hasStock(String sku, int qty) {                  // tên theo câu hỏi; query không đổi gì
    return stock.getOrDefault(sku, 0) >= qty;
}
```

Tên đã là câu hỏi thì thân hàm chỉ nên trả lời. Nếu nó vừa trả lời vừa lặng lẽ trừ kho, ai đó gọi thêm một lần để ghi log là kho lệch. Việc trừ kho để ở `reserve`. Ngoại lệ là những thao tác buộc phải gộp cho an toàn khi nhiều thread cùng chạy, như `putIfAbsent`.

Repo đang dùng `find` thì đừng thêm `fetch` cho cùng một việc, kể cả khi bạn thấy `fetch` hay hơn. AI chép theo mẫu nó gặp trước, có hai mẫu thì mỗi hôm nó chép một kiểu. Bí tên thì nhờ nó đưa vài cái, rồi chọn cái hợp với từ team đang dùng.

## Ca hỏng đứng trên cùng

```java
public Booking createBooking(User user, Seat seat) {     // guard clause: chặn biên trước
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());        // happy path ở cuối, không thụt lề
}
```

Viết `if` lồng trong `if` thì người đọc phải nhớ cả chồng điều kiện cho tới cái `else` cuối cùng. Ở đây họ xem xong một ca hỏng là quên được nó, tới dòng cuối chỉ còn việc chính. Kiểu chặn sớm này gọi là guard clause.

Exception cũng nên mang tên nghiệp vụ. `SeatAlreadyBookedException` thì tầng ngoài đổi được thành 409 cho client, còn một `RuntimeException` chung chung chỉ ra được 500.

## Lúc nào thì để yên

Một hàm 60 dòng chạy thẳng từ trên xuống, không lồng, đọc một lượt là hiểu thì đừng chẻ. Chẻ thành tám hàm con là bắt người đọc nhảy qua nhảy lại. Dấu hiệu nên tách là có comment kiểu `// bước 2` chia hàm thành khúc, hoặc lồng tới tầng thứ ba.

Interface cũng vậy, đợi có implementation thứ hai thật rồi hãy thêm. Và mỗi lần dọn, hãy để máy so kết quả cũ với kết quả mới. Vì sao thì xem bài tập đầu tiên. Cách làm với một hàm lớn chưa có test nằm ở [phần 2](https://steelreed.com/posts/clean-code-loi-boundary-va-refactor/).

## Bài tập

### Bài 1: Duyệt một refactor "không đổi hành vi"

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

### Bài 2: Chọn giữa hai thiết kế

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
