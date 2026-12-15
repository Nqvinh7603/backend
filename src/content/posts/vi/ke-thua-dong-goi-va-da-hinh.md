---
title: "Kế thừa, đóng gói và đa hình: thêm loại mới mà không sửa code cũ"
description: "Vì sao thêm một loại khách hàng lại phải sửa chín file: đặt hành vi vào đúng kiểu bằng đa hình, giữ invariant bằng đóng gói, chọn composition trước kế thừa, overload và override chọn method thế nào, và cách duyệt cây class do AI viết."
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
```mermaid
flowchart LR
  C["Người gọi:<br/>policy.feeFor(amount)"] --> I{{"FeePolicy"}}
  I --> F["FlatFee"]
  I --> P["PercentFee"]
  I -.-> X["Loại mới:<br/>thêm class, không sửa người gọi"]
```

- Hành vi nằm ngoài kiểu (chuỗi `if` theo loại) thì mỗi loại mới phải sửa mọi chỗ rẽ nhánh.
- **Đa hình**: một lời gọi, mỗi kiểu tự chạy bản của mình; **đóng gói**: object tự giữ invariant.
- **Kế thừa** là liên kết chặt nhất; mặc định dùng interface và composition, chỉ `extends` khi lớp con thay được lớp cha.
- Overload chọn lúc biên dịch theo kiểu **khai báo**; override chọn lúc chạy theo kiểu **thật**.
- Field và method `static` không đa hình, chỉ bị che.

**Đọc tiếp nếu:** code của bạn có `if (type == ...)` lặp ở nhiều file, hoặc bạn sắp duyệt một cây `extends` do AI sinh.
:::

::::sheet
### Bốn tính chất của OOP
OOP có bốn tính chất. Bài này nói **đóng gói**, **kế thừa** và **đa hình**; trừu tượng (abstract class, interface) để sang phần 4.

```mermaid
flowchart TD
  O(("OOP")) --> E["Đóng gói: giấu trạng thái, lộ hành vi"]
  O --> I["Kế thừa: tái dùng, quan hệ is-a"]
  O --> P["Đa hình: một lời gọi, nhiều cách chạy"]
  O --> A["Trừu tượng: chỉ lộ cái cần"]
```

### Kế thừa với extends và super
Lớp con mở rộng lớp cha theo quan hệ **"is-a"**: `Dog` là một `Animal`. Đây là liên kết **chặt nhất** giữa hai class.

| Quy tắc | Ý nghĩa |
| --- | --- |
| `super(...)` | Gọi constructor lớp cha; trước Java 25 phải là lệnh đầu tiên |
| Field `private` của cha | Vẫn có trong object, con không truy cập trực tiếp |
| Đơn kế thừa | Một `extends`, nhiều `implements` |
| Constructor | Không được kế thừa |

### Ưu tiên composition
Kế thừa class cụ thể làm lớp con phụ thuộc **chi tiết cài đặt** của cha. Chỉ kế thừa khi đúng is-a và lớp con thay được cha (**Liskov**).

- `InstrumentedSet extends HashSet`: `addAll` gọi `add`, đếm đôi
- `Stack extends Vector` lộ `add(index, e)`, phá LIFO
- `Square extends Rectangle` có setter: `area()` ra 16, không 20
- Sửa: hình immutable, hoặc cùng implement `sealed interface Shape`

### Đóng gói thật sự
Đóng gói là giữ **invariant** (ràng buộc luôn đúng) bằng hành vi, không phải getter/setter cho mọi field. Bảo object làm, đừng hỏi dữ liệu rồi tự làm.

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

### Overload và override
**Overload** chọn lúc biên dịch theo kiểu khai báo của đối số; **override** chọn lúc chạy theo kiểu thật của object (dynamic dispatch).

| | Overload | Override |
| --- | --- | --- |
| Signature | Khác danh sách tham số | Cùng tên, cùng tham số |
| Chọn theo | Kiểu khai báo của đối số | Kiểu thật của object |
| `static`, `private`, `final` | Overload được | Không override được |

### Kiểu khai báo và kiểu thật
**Kiểu khai báo** quyết định gọi được method nào, **kiểu thật** quyết định bản nào chạy. Upcast luôn an toàn, downcast sai ném `ClassCastException`.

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
- Mặc định ưu tiên composition, kế thừa chỉ khi đúng is-a.
- Luôn ghi `@Override` để compiler bắt gõ sai.
- Field và method `static` không có đa hình, chỉ bị che.
- Chuỗi `instanceof` rải rác là dấu hiệu thiếu đa hình.
### Điểm phỏng vấn
- Overload khác override? → Overload lúc biên dịch, override lúc chạy theo kiểu thật.
- Method static override được không? → Không, chỉ bị che theo kiểu khai báo.
- `Square extends Rectangle` sai ở đâu? → Setter phá Liskov; immutable thì an toàn.
### Lỗi thường gặp
- `list.remove(1)` trên `List<Integer>` xoá vị trí 1, không xoá giá trị 1.
- Coi getter/setter cho mọi field là đóng gói: chẳng khác public field.
- Vẽ mũi tên kế thừa UML từ cha xuống con; đúng là con lên cha.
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

## 1. Vấn đề

Phí chuyển tiền tính bằng `if (tier == STANDARD) ... else if (tier == PREMIUM) ...` ở **9 file**. Thêm hạng `CORPORATE`, AI sửa 8 file và báo xong. File thứ 9, phần xuất hoá đơn, rơi vào `else` trả phí 0: **1.200 giao dịch** miễn phí trong một tuần.

## 2. Ý chính

Hành vi theo loại nằm **ngoài** kiểu thì mỗi loại mới phải sửa mọi chỗ rẽ nhánh. Đặt nó **vào** kiểu thì thêm loại chỉ thêm một class.

| Ý tưởng | Làm gì | Ở ngôn ngữ khác |
| --- | --- | --- |
| Đa hình | một lời gọi, mỗi kiểu chạy bản của mình | Go: interface ngầm; Rust: trait |
| Đóng gói | object tự giữ invariant, logic không rơi ra ngoài | Go: field chữ thường |
| Kế thừa | lớp con tái dùng code lớp cha, quan hệ "is-a" | Go và Rust không có kế thừa class |

Kế thừa chỉ là một cách để có đa hình, và là cách gắn chặt nhất: lớp con phụ thuộc chi tiết cài đặt của lớp cha (*fragile base class*). Getter/setter cho mọi field không phải đóng gói: đóng gói là đưa **hành vi** vào object (*tell, don't ask*).

### 2.1 Chọn cách nào?

Thứ tự chọn: interface + composition → `sealed` + `switch` → `extends` class trừu tượng → `extends` class cụ thể.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Interface + mỗi loại một class | hành vi thuộc về loại, tập loại mở (strategy, plugin) | chỉ có một cài đặt "để sau này mở rộng" |
| `sealed` + `switch` pattern | tập loại đóng, logic thuộc nơi xử lý (map sang HTTP) | người ngoài cần thêm loại |
| `extends` | đúng "is-a" **và** lớp con thay được cha ở mọi chỗ (Liskov) | chỉ để tái dùng vài method |

**Kiểu khai báo** (bên trái `=`) quyết định được gọi method nào và overload nào; **kiểu thật** quyết định bản override nào chạy.

## 3. Trong Java

Interface cho đa hình, `record` cho từng loại.

```java
interface FeePolicy { BigDecimal feeFor(BigDecimal amount); }

record FlatFee(BigDecimal fee) implements FeePolicy {
    public BigDecimal feeFor(BigDecimal amount) { return fee; }
}
record PercentFee(BigDecimal rate) implements FeePolicy {
    public BigDecimal feeFor(BigDecimal amount) {
        return amount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }
}

class Account {                                       // đóng gói: invariant ở một chỗ
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient");
        balance = balance.subtract(amount);
    }
}

BigDecimal fee = policy.feeFor(amount);               // thêm loại phí: không sửa dòng này
```

Ngôn ngữ khác: C# phải ghi `virtual`/`override` vì method mặc định không ảo; TypeScript không cần `implements`.

::::deep[Overload, override, che field và Liskov]
- Override không được thu hẹp access, không ném checked exception rộng hơn; method `private` và `static` không override được.
- Overload chọn lúc biên dịch theo kiểu **khai báo** của đối số: `print(Object)` và `print(String)`, gọi với biến kiểu `Object` trỏ tới chuỗi thì chạy bản `Object`.
- `List<Integer>.remove(1)` gọi overload `remove(int index)`, xoá theo vị trí; muốn xoá giá trị thì `remove(Integer.valueOf(1))`.
- Field không có đa hình: lớp con khai báo field cùng tên chỉ **che** field cha; `Animal a = new Dog(); a.name` đọc field của `Animal`.
- **Liskov**: lớp con phải thay được lớp cha ở mọi chỗ. `Square extends Rectangle` vỡ khi `Rectangle` có `setWidth`: đặt rộng 5, cao 4 cho hình vuông thì diện tích không còn 20. Record immutable (không setter) thì quan hệ đó lại an toàn.
- Downcast sai ném `ClassCastException` lúc chạy; dùng pattern `if (a instanceof Dog d)` thay cho cast trần.
::::

## 4. Làm việc với AI

**Giao cho AI:** gom chuỗi `if (type == ...)` thành interface + class mỗi loại, viết test cho mỗi loại.

**Tự kiểm trong code AI viết:**

- [ ] Không có `if`/`switch` theo loại lặp ở nhiều file; hành vi theo loại nằm trong kiểu.
- [ ] `extends` chỉ khi lớp con thay được cha ở mọi chỗ; tái dùng code thì composition.
- [ ] Không có setter cho mọi field; method nghiệp vụ giữ invariant.
- [ ] Không có `default` âm thầm trả giá trị cho loại lạ.

## 5. Bài tập

### Bài 1: Duyệt `Square extends Rectangle`

AI viết, mô tả "hình vuông là hình chữ nhật nên kế thừa cho tái dùng". Tìm lỗi, nêu test chứng minh, sửa.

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
Vi phạm **Liskov**: code dùng `Rectangle` mong `setWidth(5); setHeight(4)` cho diện tích 20; với `Square` nó ra 16. "Hình vuông là hình chữ nhật" đúng về tính chất, sai khi class có hành vi thay đổi trạng thái.

Test: `void resize(Rectangle r) { r.setWidth(5); r.setHeight(4); assertEquals(20, r.area()); }` gọi với `new Square()`: đỏ.

Sửa: bỏ setter, dùng record immutable `record Rect(int w, int h)` và `record Square(int side)` cùng implement `sealed interface Shape { int area(); }`. Đổi kích thước là tạo object mới.
::::

### Bài 2: Chọn interface hay sealed

Phí chuyển tiền có 4 hạng; sắp tới đối tác được tự thêm hạng riêng qua plugin. AI đề xuất `sealed interface FeePolicy permits Standard, Premium, Vip, Corporate` với một `switch` ở service. Chọn, nêu lý do, nêu khi nào sealed đúng hơn.

::::deep[Lời giải Bài 2]
Chọn **interface mở** (không sealed), mỗi hạng một class có `feeFor`: đối tác thêm hạng mà không sửa code của bạn, người gọi chỉ biết `policy.feeFor(amount)`.

Sealed + `switch` đúng khi tập loại **do bạn sở hữu** và logic thuộc về nơi xử lý chứ không thuộc về loại: ví dụ map `PaymentResult` sang HTTP status. Khi đó thêm kiểu con là lỗi biên dịch ở mọi `switch` chưa xử lý, đúng điều bạn muốn.
::::

## Tóm tắt

- Hành vi theo loại đặt trong kiểu, không rải `if` theo loại.
- Đa hình: một lời gọi, mỗi kiểu chạy bản của mình.
- Đóng gói là hành vi giữ invariant, không phải getter/setter cho mọi field.
- Interface và composition trước; `extends` chỉ khi Liskov đúng.
- Kiểu khai báo chọn overload; kiểu thật chọn override.

Đọc thêm: [Phần 4: Abstract class, interface](/posts/abstract-class-va-interface).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| encapsulation | /ɪnˌkæpsjuˈleɪʃn/ | đóng gói | "Encapsulation is about protecting invariants, not just adding getters and setters." |
| inheritance | /ɪnˈherɪtəns/ | kế thừa | "I use inheritance only for true is-a relationships." |
| polymorphism | /ˌpɑːliˈmɔːrfɪzəm/ | đa hình | "Polymorphism lets me add a new shape without touching the calling code." |
| override / overload | /ˌoʊvərˈraɪd/ /ˌoʊvərˈloʊd/ | ghi đè / nạp chồng | "Overloading is resolved at compile time; overriding at runtime." |
| dynamic dispatch | /daɪˈnæmɪk dɪˈspætʃ/ | chọn method lúc chạy | "Dynamic dispatch picks the implementation based on the runtime type." |
| method hiding | | che method static | "Static methods are hidden, not overridden." |
| fragile base class | /ˈfrædʒl/ | lớp cha "mong manh" | "Deep hierarchies suffer from the fragile base class problem." |
| Liskov substitution | /ˈlɪskɒf/ | nguyên tắc thay thế Liskov | "Square extending Rectangle violates Liskov substitution." |
| generalization | /ˌdʒenrələˈzeɪʃn/ | tổng quát hoá (mũi tên kế thừa trong UML) | "The generalization arrow points from the subclass to the superclass." |
| upcast / downcast | /ˈʌpkæst/ /ˈdaʊnkæst/ | ép kiểu lên / ép kiểu xuống | "An upcast is always safe; a downcast can throw ClassCastException." |
| field hiding | | field lớp con che field lớp cha | "Fields aren't polymorphic; a field with the same name just hides the parent's." |
