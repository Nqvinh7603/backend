---
title: "Kế thừa, đóng gói và đa hình: thêm loại mới mà không sửa code cũ"
description: "Phí chuyển tiền tính bằng if ở 9 file. Thêm một hạng khách, sửa sót một file, và 1.200 giao dịch không thu được phí. Gỡ dần đoạn if đó để hiểu đa hình, đóng gói, và vì sao nên dè chừng với extends."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [inheritance, encapsulation, polymorphism, dynamic-dispatch, method-overloading, downcasting]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · **3. Kế thừa, đóng gói, đa hình** · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
Để mỗi loại tự biết cách tính của mình thì thêm loại mới chỉ là thêm một class, chỗ gọi giữ nguyên. Đó là đa hình. Đóng gói là để object giữ dữ liệu cùng với luật của dữ liệu đó. Kế thừa bằng `extends` buộc hai class vào nhau rất chặt, chỉ dùng khi class con thay được class cha ở mọi chỗ.
:::

::::sheet
### Bốn tính chất của OOP
OOP có bốn tính chất là đóng gói, kế thừa, đa hình và trừu tượng. Bài này nói ba tính chất đầu, trừu tượng nằm ở phần 4.

```mermaid
flowchart TD
  O(("OOP")) --> E["Đóng gói: giấu trạng thái, lộ hành vi"]
  O --> I["Kế thừa: tái dùng, quan hệ is-a"]
  O --> P["Đa hình: một lời gọi, nhiều cách chạy"]
  O --> A["Trừu tượng: chỉ lộ cái cần"]
```

### Kế thừa với extends và super
Class con là một loại của class cha, ví dụ `Dog` là một `Animal`. Kế thừa buộc hai class vào nhau rất chặt.

| Quy tắc | Ý nghĩa |
| --- | --- |
| `super(...)` | Gọi constructor class cha; trước Java 25 phải là lệnh đầu tiên |
| Field `private` của cha | Có trong object, class con không truy cập trực tiếp được |
| Đơn kế thừa | Chỉ một `extends`, được nhiều `implements` |
| Constructor | Không được kế thừa |

### Dùng composition thay cho extends
Kế thừa làm class con phụ thuộc vào code bên trong class cha. Chỉ dùng `extends` khi class con thay được class cha ở mọi chỗ (**nguyên tắc Liskov**).

- `InstrumentedSet extends HashSet` đếm đôi vì `addAll` gọi `add`
- `Stack extends Vector` lộ `add(index, e)` nên chèn được vào giữa
- `Square extends Rectangle` có setter nên `area()` ra 16 thay vì 20
- Cách sửa là bỏ setter, cùng implement `sealed interface Shape`

### Đóng gói để object tự giữ luật của dữ liệu
**Đóng gói** là để object giữ dữ liệu cùng với luật của nó. Chỗ gọi dùng `withdraw` thay vì tự lấy số dư ra trừ.

```java
class Account {
  private BigDecimal balance = BigDecimal.ZERO;
  void withdraw(BigDecimal amount) {
    if (balance.compareTo(amount) < 0)
      throw new IllegalStateException("insufficient");
    balance = balance.subtract(amount);
  }
}
```

### Overload chọn lúc biên dịch, override chọn lúc chạy
Overload được chọn theo kiểu khai báo của đối số. Override được chọn theo kiểu thật của object, gọi là **dynamic dispatch**.

| | Overload | Override |
| --- | --- | --- |
| Signature | Khác danh sách tham số | Cùng tên, cùng tham số |
| Chọn theo | Kiểu khai báo của đối số | Kiểu thật của object |
| `static`, `private`, `final` | Overload được | Không override được |

### Kiểu khai báo, kiểu thật và ép kiểu object
Kiểu khai báo quyết định gọi được method nào, kiểu thật quyết định bản nào chạy. Upcast luôn an toàn, downcast sai kiểu thì ném `ClassCastException`.

```java
Animal a = new Dog();  // upcast
a.sound();             // "Gâu": kiểu thật quyết định
// a.wagTail();        // lỗi biên dịch
if (a instanceof Dog dog) {  // Java 16
  dog.wagTail();
}
Dog x = (Dog) new Cat(); // ClassCastException
```

### Ghi nhớ
- Chọn composition trước, chỉ kế thừa khi class con thay được class cha.
- Luôn ghi `@Override` để compiler báo khi gõ sai tên.
- Field và method `static` không có đa hình, chỉ bị che.
- Nhiều chuỗi `instanceof` rải rác thường là chỗ nên dùng đa hình.
### Điểm phỏng vấn
- Overload khác override thế nào? → Overload chọn lúc biên dịch, override chọn lúc chạy theo kiểu thật.
- Method `static` override được không? → Không, nó chỉ bị che theo kiểu khai báo.
- `Square extends Rectangle` sai ở đâu? → Setter phá nguyên tắc Liskov, bỏ setter thì an toàn.
### Lỗi thường gặp
- `list.remove(1)` trên `List<Integer>` xoá phần tử ở vị trí 1, không xoá giá trị 1.
- Viết getter và setter cho mọi field rồi coi đó là đóng gói.
- Vẽ mũi tên kế thừa UML từ cha xuống con, trong khi đúng là từ con lên cha.
::::

::::lab
**Nhiệm vụ:** Thêm phí chuyển theo hạng khách cho MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.fee`): chọn phí bằng đa hình, không `if`/`else`, rồi phá đóng gói sổ cái.

**Tự viết:** `FeePolicy`, `Tier`, `Account`, `FeeTransferService`, `FeeDemo` · **Được nhờ agent:** khung test.

1. Tạo interface `FeePolicy` (`Money feeFor(Money amount)`) và ba record: `FlatFee` 1.100 VND, `PercentFee` 0,5% HALF_UP, `NoFee`.
2. Tạo enum `Tier` (`STANDARD`, `PREMIUM`, `VIP`), mỗi hằng mang một `FeePolicy`; không `switch` trên hạng.
3. Viết `Account` giữ `List<LedgerEntry>` riêng, invariant `balance == tổng entries`; `entries()` trả `List.copyOf`.
4. Viết `transfer(fromId, toId, amount)`: người gửi trả tiền cộng phí, phí vào tài khoản `FEE`.
5. Viết `FeeDemo` chuyển 200.000 VND từ mỗi hạng, rồi gọi `entries().add(...)` từ ngoài, in số dư cạnh tổng sổ cái.
6. Viết test từng policy và ca đủ gốc nhưng thiếu phí; chạy `mvn test`.

### Kết quả phải thấy
```text
STANDARD -> B 200000.00 VND, fee 1100.00 VND, balance 798900.00 VND
PREMIUM  -> B 200000.00 VND, fee 1000.00 VND, balance 799000.00 VND
VIP      -> B 200000.00 VND, fee 0.00 VND, balance 800000.00 VND
FEE account: 2100.00 VND
caller add -> UnsupportedOperationException
balance 798900.00 VND | ledger sum 798900.00 VND | equal: true
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Cho `entries()` trả thẳng field `entries`: demo in `balance 798900.00 VND | ledger sum 1298900.00 VND | equal: false`, test `callerCannotChangeLedger` đỏ. Field vẫn `private` nhưng getter đã lộ list.

### Agent hỏi lại bạn
- Thêm hạng `CORPORATE` miễn phí dưới 1 triệu: sửa file nào, theo nguyên tắc gì?
- Khi `Account` thêm một entry mới, `List.copyOf` khác `Collections.unmodifiableList` ra sao?
- `VipAccount extends Account` override `debit` cho phép số dư âm: có phá Liskov?
::::

```java
BigDecimal fee;
if (tier == Tier.STANDARD)     fee = new BigDecimal("1100");
else if (tier == Tier.PREMIUM) fee = amount.multiply(new BigDecimal("0.005"));
else                           fee = BigDecimal.ZERO;   // VIP
```

Đoạn tính phí chuyển tiền này nằm ở 9 file. Công ty thêm hạng `CORPORATE`, bạn nhờ AI sửa, nó sửa 8 file rồi báo xong. File thứ 9 là phần xuất hoá đơn. Ở đó `CORPORATE` không khớp nhánh nào nên rơi xuống `else`, phí bằng 0. Một tuần sau mới có người để ý, lúc đó đã có 1.200 giao dịch không thu phí.

Java không báo gì vì với nó đoạn code vẫn đúng. Chừng nào cách tính phí còn nằm ở chỗ gọi, mỗi hạng mới lại là một lần đi tìm cho đủ 9 chỗ.

## Dùng đa hình với interface để thay chuỗi if

Thử để chỗ gọi chỉ hỏi "phí cho số tiền này là bao nhiêu", còn trả lời ra sao là việc của từng loại phí:

```java
interface FeePolicy { BigDecimal feeFor(BigDecimal amount); }

record FlatFee(BigDecimal fee) implements FeePolicy {
    @Override public BigDecimal feeFor(BigDecimal amount) { return fee; }
}
record PercentFee(BigDecimal rate) implements FeePolicy {
    @Override public BigDecimal feeFor(BigDecimal amount) {
        return amount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }
}

BigDecimal fee = policy.feeFor(amount);   // thay cho cả chuỗi if
```

Interface quy định một class phải có những method nào: class nào ghi `implements FeePolicy` thì phải có method `feeFor`. Ở đây có hai class như vậy, một cái thu phí cố định, một cái thu theo phần trăm. `record` là cách viết ngắn cho class chỉ giữ vài giá trị không đổi.

Dòng cuối luôn giống nhau, nhưng chạy ra cách tính nào thì tuỳ object đang nằm trong `policy`. Chuyển 200.000 với `PercentFee` 0,5% ra 1.000, với `FlatFee` ra 1.100. Cùng một lời gọi mà mỗi loại chạy bản của mình thì gọi là đa hình (polymorphism). `CORPORATE` cần cách tính riêng thì viết thêm một class, không phải mở lại 9 file kia.

```mermaid
flowchart LR
  C["Người gọi:<br/>policy.feeFor(amount)"] --> I{{"FeePolicy"}}
  I --> F["FlatFee"]
  I --> P["PercentFee"]
  I -.-> X["Loại mới:<br/>thêm class, không sửa người gọi"]
```

Vẫn cần một chỗ nối hạng khách với loại phí. Để ở enum `Tier`, mỗi hạng mang sẵn một `FeePolicy`, thì thêm hạng mà quên phí là không biên dịch được.

## Override chọn method lúc chạy, overload chọn lúc biên dịch

Trong `FeePolicy policy = new PercentFee(rate)` có hai kiểu. Bên trái là kiểu khai báo, bên phải là kiểu thật của object. Compiler chỉ nhìn kiểu khai báo, nên `policy.rate()` bị báo lỗi dù `PercentFee` có method đó. Tới lúc chạy, Java nhìn kiểu thật để chọn bản `feeFor`.

Class con viết lại method đã có ở class cha hay interface gọi là override. Ghi `@Override` lên trên thì gõ sai tên là compiler báo ngay.

Overload có tên gần giống nhưng là việc khác: nhiều method trùng tên, khác tham số. Giả sử có `print(Object o)` và `print(String s)`. Biến khai báo `Object x = "chào"`, gọi `print(x)` thì bản `Object` chạy, dù bên trong là chuỗi. Overload được chốt từ lúc biên dịch, theo kiểu khai báo.

## Dùng đóng gói để Account tự kiểm số dư

Có phí rồi thì trừ tiền. Kiểu hay gặp là `Account` có `getBalance` và `setBalance`, chỗ gọi lấy số dư ra so, trừ, rồi gán lại. Field đúng là `private`, nhưng luật "không được rút quá số dư" lại nằm bên ngoài, ở từng chỗ gọi. Chỉ cần một chỗ quên kiểm là sai, giống đoạn tính phí nằm ở 9 file.

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient");
        balance = balance.subtract(amount);
    }
}
```

Giờ muốn rút tiền thì phải gọi `withdraw`, và method này luôn kiểm số dư trước. Để object giữ dữ liệu cùng với luật của nó như vậy gọi là đóng gói (encapsulation). Khi duyệt code mà gặp một class toàn getter với setter, mình đi tìm xem luật của nó đang nằm ở đâu. Thường là nằm rải ở nhiều nơi, và có nơi thiếu.

## Dùng composition thay cho extends khi cần tái sử dụng code

Viết `class B extends A` thì B có sẵn những gì A có. Đó là kế thừa (inheritance), nghe rất tiện nên dễ bị lạm dụng.

Ví dụ bạn muốn một `HashSet` biết đếm số lần thêm. Bạn cho class của mình `extends HashSet`, override `add` để cộng 1 và `addAll` để cộng số phần tử. Gọi `addAll` với 3 phần tử, bộ đếm ra 6. Bên trong `HashSet`, `addAll` lại gọi `add` cho từng cái, nên mỗi phần tử bị đếm hai lần. Class con đúng hay sai phụ thuộc vào code bên trong class cha, thứ bạn không viết và có thể đổi ở bản Java sau.

Giữ một `HashSet` trong field rồi gọi tới nó thì không gặp lỗi này. Cách đó gọi là composition, và là cách mình chọn trước. `extends` để dành cho khi class con đứng vào bất cứ chỗ nào của class cha mà code ở đó vẫn đúng. Yêu cầu này có tên là nguyên tắc Liskov, bài tập 1 cho thấy nó bị phá ra sao.

## Bài tập

### Bài 1: Duyệt `Square extends Rectangle`

AI viết hai class này và giải thích: "hình vuông là hình chữ nhật nên kế thừa cho đỡ viết lại". Tìm lỗi, nghĩ ra một test chứng minh, rồi sửa.

```java
class Rectangle {
    protected int width, height;
    void setWidth(int w) { width = w; }
    void setHeight(int h) { height = h; }
    int area() { return width * height; }
}
class Square extends Rectangle {
    @Override void setWidth(int w) { width = w; height = w; }
    @Override void setHeight(int h) { width = h; height = h; }
}
```

::::deep[Lời giải Bài 1]
Ai cầm một `Rectangle`, đặt rộng 5 rồi cao 4, đều chờ diện tích 20. Đưa cho họ một `Square` thì ra 16, vì đặt chiều cao đã sửa luôn chiều rộng. Trong toán, hình vuông đúng là hình chữ nhật. Trong code thì `Rectangle` còn hứa thêm rằng hai cạnh đổi được độc lập, và `Square` không giữ được lời hứa đó.

Test: `void resize(Rectangle r) { r.setWidth(5); r.setHeight(4); assertEquals(20, r.area()); }`, gọi với `new Square()` là đỏ.

Sửa bằng cách bỏ setter. Viết `record Rect(int w, int h)` và `record Square(int side)`, cả hai implement `sealed interface Shape { int area(); }`. Muốn đổi kích thước thì tạo object mới.
::::

### Bài 2: Chọn interface thường hay sealed interface

Phí đang có 4 hạng, và sắp tới đối tác được tự thêm hạng của họ qua plugin. AI đề xuất `sealed interface FeePolicy permits Standard, Premium, Vip, Corporate` cùng một `switch` ở service. `sealed` nghĩa là chỉ những class có tên sau `permits` mới được implement. Bạn có theo không, và khi nào `sealed` là lựa chọn đúng?

::::deep[Lời giải Bài 2]
Không theo. Đối tác không thêm được class của họ vào danh sách `permits` nằm trong code của bạn. Dùng interface thường, mỗi hạng một class có `feeFor`, chỗ gọi chỉ biết `policy.feeFor(amount)`.

`sealed` hợp khi chính bạn quyết định có bao nhiêu loại, và việc xử lý không thuộc về loại đó. Ví dụ đổi `PaymentResult` sang mã HTTP: thêm một kiểu kết quả mới thì mọi `switch` chưa xử lý nó đều không biên dịch được, đúng thứ bạn cần.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| encapsulation | /ɪnˌkæpsjuˈleɪʃn/ | đóng gói | "Encapsulation is about protecting invariants, not just adding getters and setters." |
| inheritance | /ɪnˈherɪtəns/ | kế thừa | "I use inheritance only for true is-a relationships." |
| polymorphism | /ˌpɑːliˈmɔːrfɪzəm/ | đa hình | "Polymorphism lets me add a new shape without touching the calling code." |
| override / overload | /ˌoʊvərˈraɪd/ /ˌoʊvərˈloʊd/ | ghi đè / nạp chồng | "Overloading is resolved at compile time; overriding at runtime." |
| dynamic dispatch | /daɪˈnæmɪk dɪˈspætʃ/ | chọn method lúc chạy | "Dynamic dispatch picks the implementation based on the runtime type." |
| method hiding | | che method static | "Static methods are hidden, not overridden." |
| fragile base class | /ˈfrædʒl/ | lớp cha sửa một chút là lớp con dễ hỏng | "Deep hierarchies suffer from the fragile base class problem." |
| Liskov substitution | /ˈlɪskɒf/ | nguyên tắc thay thế Liskov | "Square extending Rectangle violates Liskov substitution." |
| generalization | /ˌdʒenrələˈzeɪʃn/ | tổng quát hoá (mũi tên kế thừa trong UML) | "The generalization arrow points from the subclass to the superclass." |
| upcast / downcast | /ˈʌpkæst/ /ˈdaʊnkæst/ | ép kiểu lên / ép kiểu xuống | "An upcast is always safe; a downcast can throw ClassCastException." |
| field hiding | | field lớp con che field lớp cha | "Fields aren't polymorphic; a field with the same name just hides the parent's." |
