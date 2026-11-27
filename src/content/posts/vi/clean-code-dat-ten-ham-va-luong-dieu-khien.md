---
title: "Code dễ đọc cho người và AI: đặt tên, hàm và luồng điều khiển"
description: "Vì sao độ dễ đọc quyết định chi phí thay đổi khi người đọc code gồm cả đồng nghiệp lẫn AI agent: độ phức tạp theo Ousterhout, đặt tên theo câu hỏi, hàm làm một việc, luồng phẳng, và cách duyệt refactor do AI viết."
date: 2026-11-18
area: oop-design
level: mid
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

## 1. Vấn đề thật

Ngưỡng miễn phí vận chuyển `500_000` viết cứng ở controller, service tính giá và template email. Bạn nhờ AI đổi thành 300.000; nó sửa hai file đã mở và báo xong. Hai tuần sau khách phàn nàn email vẫn ghi ngưỡng cũ.

## 2. Vì sao cần

**Ý chính:** chi phí của code nằm ở lúc sửa: người sửa (hay agent) phải tìm đủ mọi chỗ liên quan, và độ phức tạp làm họ tìm sót.

Theo John Ousterhout, **độ phức tạp** sinh từ hai nguồn: **phụ thuộc** (một đoạn không sửa được độc lập) và **mơ hồ** (thông tin quan trọng bị giấu).

```mermaid
flowchart TD
  C["Độ phức tạp"] --> D["Phụ thuộc"]
  C --> O["Mơ hồ"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Thiếu nhất quán"]
  I --> U["Unknown unknowns"]
```

| Triệu chứng | Với người đọc | Với AI agent |
| --- | --- | --- |
| **Change amplification** (sửa một, đụng nhiều) | đổi ngưỡng phải sửa ba file | sửa chỗ nó thấy, bỏ sót chỗ không thấy |
| **Cognitive load** (phải nhớ quá nhiều) | thứ tự gọi, cờ nào bật, field nào null | phải nạp nhiều file vào context, dễ sót ràng buộc |
| **Unknown unknowns** (không biết mình cần biết gì) | hai tuần sau mới thấy chỗ sót | không tên hay kiểu nào dẫn tới chỗ đó, nên không tìm |

Agent tìm code bằng tìm kiếm chữ và đọc theo tên. Một khái niệm hai cách gọi (`findBy`, `getBy`) thì nó chép theo chỗ gặp trước. Nên **nhất quán quan trọng hơn "đúng nhất"**.

## 3. Mô hình tư duy

**Ý chính:** viết cho người đọc chỉ thấy một màn hình và không hỏi được tác giả; điều họ cần biết phải nằm ở tên, kiểu và lỗi compiler.

Phần khó là biết khi nào **không** nên theo quy tắc:

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tách hàm | có comment `// bước 2` chia khúc, lồng sâu | hàm 60 dòng tuần tự, không lồng, đã dễ đọc |
| Gộp code trùng (DRY) | hằng số, quy tắc nghiệp vụ: gộp ngay | hai đoạn giống nhau nhưng đổi vì hai lý do; chờ lần thứ ba |
| Interface, abstraction | đã có hai implementation thật | "để sau này mở rộng" (over-engineering) |
| `sealed interface` + `record` | tập biến thể cố định do bạn sở hữu | plugin do người khác mở rộng |
| Code "bẩn" vì hiệu năng | đường nóng đã đo bằng profiler | chưa đo |
| Viết nhanh, bỏ qua sạch sẽ | prototype sẽ vứt đi | code sống trên production |

## 4. Trong Java

**Ý chính:** bốn thói quen: tên theo câu hỏi, hàm một việc, guard clause, để compiler giữ các biến thể.

| Quy tắc | Tồi | Tốt |
| --- | --- | --- |
| Boolean đặt theo câu hỏi | `checkScope()` | `hasScope(token, "orders:write")` |
| Class là vai trò | `DiscountManager` | `DiscountCalculator` |
| Phân biệt bằng thuộc tính | `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| Một khái niệm một từ | `find` chỗ này, `get`/`fetch` chỗ khác | chỉ `find` |

```java
// Hàm làm một việc (CQS): query không đổi gì, command thất bại thì ném lỗi
boolean hasStock(String sku, int qty) {
    return stock.getOrDefault(sku, 0) >= qty;
}

// Guard clause: chặn trường hợp biên trước, happy path ở cuối không thụt lề
public Booking createBooking(User user, Seat seat) {
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());
}
```

Biến thể mới là class anh em (`sealed interface` + `record`) để compiler chỉ ra mọi `switch` sót. Ngôn ngữ khác: Go dùng `if err != nil { return err }` làm guard clause; TypeScript dùng discriminated union thay `sealed`; C# có `record` và `switch` theo pattern. Code trong bài đã chạy trên JDK 21 kèm kiểm tra tự động.

::::deep[Vì sao cần: bốn chữ "-able" và kinh tế của code bẩn]
Lý do là chi phí thay đổi: code sạch tăng gần tuyến tính, code bẩn gần hàm mũ, hai đường cắt nhau sau vài tuần.

| Chữ "-able" | Nghĩa |
| --- | --- |
| **Readable** | người mới hiểu một hàm mà không phải hỏi tác giả |
| **Maintainable** | sửa một quy tắc nghiệp vụ chỉ đụng một chỗ |
| **Testable** | test logic không cần database, Kafka hay đồng hồ thật |
| **Scalable** (codebase) | thêm người, thêm tính năng mà tốc độ không giảm |

- Code nhanh và bẩn rẻ hơn vài tuần đầu, rồi mỗi tính năng tốn công hơn và dễ làm vỡ chỗ khác hơn; đó là gốc chung của nhiều bug và ra thị trường chậm. Hai đường chi phí cắt nhau sau vài tuần, không phải vài năm.
- Brian Foote và Joseph Yoder: nếu bạn nghĩ kiến trúc tốt là đắt, hãy thử kiến trúc tồi.
- Mục tiêu cuối, như kiến trúc sạch của Robert C. Martin, là **giảm công sức con người** để xây và bảo trì hệ thống; clean code chỉ là phương tiện.
- Hình dung: bếp dùng chung: dọn ngay tốn vài phút, để dồn thì bữa nào cũng phải dọn trước.

:::tradeoff[Clean code, hiệu năng và tốc độ ra thị trường]{level=mid}
- **Với hiệu năng**: thường không xung đột, vì JIT của HotSpot inline hàm nhỏ. Xung đột thật chỉ ở đường nóng đã đo bằng profiler: tối ưu cục bộ, giấu phần "bẩn" sau một tên rõ, ghi comment kèm số đo, giữ benchmark JMH.
- **Với tốc độ giao hàng**: nếu chấp nhận nợ kỹ thuật để kịp deadline, ghi thành ticket có người chịu trách nhiệm và hạn chót.
- Cách chọn: prototype sẽ vứt đi thì viết nhanh; code sống trên production thì viết sạch từ đầu.
:::
::::

::::deep[Độ phức tạp: sơ đồ đầy đủ, ví dụ và định nghĩa của Ousterhout]

```mermaid
graph TD
  S[Code smell] --> C[Độ phức tạp]
  S --> B[Thiếu cảm nhận cái đẹp]
  C --> D[Phụ thuộc]
  C --> O[Mơ hồ]
  D --> CA((Change amplification))
  D --> CL((Cognitive load))
  O --> I[Thiếu nhất quán]
  I --> UU((Unknown unknowns))
  B --> W((Không hỏi vì sao))
  B --> R((Không đọc))
```

| | Nghĩa | Ví dụ |
| --- | --- | --- |
| **Phụ thuộc** (nguyên nhân) | không sửa được độc lập | ngưỡng `500_000` viết cứng ở ba nơi |
| **Mơ hồ** (nguyên nhân) | thông tin quan trọng bị giấu | `status` kiểu `int`, không ai nhớ `3` là gì |
| **Change amplification** | sửa đơn giản đụng nhiều nơi | đổi ngưỡng sửa ba file |
| **Cognitive load** | phải nhớ quá nhiều mới sửa an toàn | thứ tự gọi, cờ nào bật, field nào null |
| **Unknown unknowns** | không biết mình cần biết gì | hai tuần sau mới thấy chỗ thứ tư |

:::pitfall[Thiếu nhất quán sinh ra unknown unknowns]{level=mid}
Nửa dùng `BigDecimal` cho tiền, nửa `double`; nửa `findBy`, nửa `getBy`. Trong một codebase, **nhất quán quan trọng hơn "đúng nhất"**.
:::

- John Ousterhout (*A Philosophy of Software Design*): độ phức tạp là bất cứ thứ gì làm code khó hiểu hoặc khó sửa. Phụ thuộc nghĩa là một đoạn code không hiểu hay sửa được độc lập.
- Gốc thứ hai là chủ quan: **thiếu cảm nhận cái đẹp** (không hỏi "vì sao", không đọc code).
- Ví dụ ngưỡng: `500_000` viết cứng ở controller, service tính giá và template email; ví dụ unknown unknowns: chỗ thứ tư dùng hằng số cũ. Cognitive load (gánh nặng nhận thức): thứ tự gọi hàm, cờ nào bật ở đâu, field nào null được.
- Một khái niệm làm hai cách thì không suy từ chỗ này ra chỗ khác được; khi `findBy` và `getBy` khác ngữ nghĩa, chỗ nào quên kiểm tra là có bug. Đổi quy ước thì đổi hết hoặc ghi rõ ranh giới.
::::

::::deep[Luyện thế nào, trình tự viết code, OCP và DIP]
Luyện theo hai vế của định nghĩa, và đừng thiết kế quá mức cần.

| Vế | Luyện bằng |
| --- | --- |
| Dễ hiểu | đặt tên, quy ước, format, code review, static analysis (Checkstyle, Sonar, Error Prone) |
| Dễ thay đổi | nguyên tắc thiết kế, design pattern, unit test, refactor |

**KISS** còn nghĩa là **không over-engineering**: interface có đúng một implementation "để sau này mở rộng" hiếm khi hoàn vốn.

- Robert C. Martin: nếu Open-Closed là *mục tiêu* thì Dependency Inversion là *cơ chế chính*. OCP qua Strategy ở bài [design pattern qua refactor](/posts/design-pattern-qua-refactor), DIP ở bài [IoC và DI](/posts/ioc-va-dependency-injection); bài này chỉ áp SRP và OCP ở mức class.
- **Đọc** code tốt (Spring Framework, Kafka client, Guava; ví dụ class `KafkaProducerMetrics` đọc một lượt là hiểu) và sách để có cảm nhận cái đẹp.
- **Kỷ luật nhưng thực dụng.**
- **Thực hành** với độ phức tạp thật: hiểu domain, sửa triệu chứng ngay khi thấy, refactor thường xuyên, pair programming.

Trình tự viết code:

1. Viết tên các bước chính trước, như mục lục.
2. Viết code theo các bước.
3. **Đọc lại và refactor một phần trước khi chạy thử**, lúc bối cảnh còn nóng.
4. Unit test, mở merge request nhỏ.
5. Tuỳ chọn refactor thêm cho sạch hoặc cho nhanh (có số đo).
::::

::::deep[Đặt tên: bảng đầy đủ và ví dụ `scope`, `isScope`]
Tên nói vai trò hoặc hành động, phân biệt bằng thuộc tính, một từ cho một khái niệm.

| Quy tắc | Tồi | Tốt |
| --- | --- | --- |
| Class là danh từ chỉ vai trò, method là động từ | `DiscountManager` | `DiscountCalculator`, `reserveSeat` |
| Phân biệt bằng thuộc tính | `CacheImpl`, `ICache` | `Cache` với `LocalCache`, `RemoteCache` |
| Tránh tên mơ hồ | `data`, `info`, `tmp`, `msg1`/`msg2` | `requestMessage`/`replyMessage` |
| Đọc thành tiếng được | `genymdhms` | `generationTimestamp` |
| Không tiền tố kiểu | `strName`, `listUsers` | `users`, `ordersById` |
| Nhất quán từ vựng | `find` ở repository, `get`/`fetch` chỗ khác | chỉ `find` |

`boolean isScope = checkScope();` hay được khen hơn `boolean scope = ...`, nhưng vẫn chưa nói scope **cái gì**, `true` nghĩa là **gì**.

:::pitfall[Method `checkX()` trả boolean không nói `true` nghĩa là gì]{level=mid}
Đặt theo câu hỏi: `boolean withinScope = isWithinTokenScope(requiredScope);` hoặc `hasScope(token, "orders:write")`. Dành `check`/`validate` cho method trả `void` và ném exception khi vi phạm.
:::

- Tên là tài liệu duy nhất ai đọc code cũng đọc. Phil Karlton: hai việc khó nhất là invalidate cache và đặt tên.
- `CacheImpl` hay `ICache` không nói khác gì so với `Cache`.
- Tiền tố kiểu thành sai khi kiểu đổi; `msg1`/`msg2` có lẽ là `requestMessage`/`replyMessage`.
- `checkScope()` có thể là "kiểm tra rồi ném exception", "true nếu hợp lệ" hoặc "true nếu có vấn đề"; người gọi phải mở code ra đọc. `is` chỉ giúp đọc ra boolean.
::::

::::deep[Hàm: stepdown, CQS, kích thước, hàm thuần và DRY]
Hàm đọc từ trên xuống như kể chuyện, làm một việc, không vừa đổi trạng thái vừa trả lời.

| Quy tắc | Nghĩa |
| --- | --- |
| **Stepdown rule** | hàm cấp cao ở trên, hàm nó gọi nằm ngay dưới |
| **Làm một việc** | một lý do để đổi; `isValidPassword` không tạo session |
| **CQS** (Command Query Separation) | hoặc *làm* (command, trả `void`), hoặc *trả lời* (query, không đổi trạng thái) |

```java
// Vi phạm CQS: tên nghe như query nhưng lại trừ kho
boolean checkAndReserve(String sku, int qty) {
    int left = stock.getOrDefault(sku, 0);
    if (left < qty) return false;
    stock.put(sku, left - qty);
    return true;
}

// Tách ra: query không đổi gì, command thất bại thì ném lỗi có bối cảnh
boolean hasStock(String sku, int qty) {
    return stock.getOrDefault(sku, 0) >= qty;
}

void reserve(String sku, int qty) {
    int left = stock.getOrDefault(sku, 0);
    if (left < qty) {
        throw new IllegalStateException("Not enough stock for " + sku + ": need " + qty + ", have " + left);
    }
    stock.put(sku, left - qty);
}
```

`reserve` vẫn kiểm tra lại vì hai thread có thể cùng thấy `hasStock` trả `true`. `Map.putIfAbsent`, `AtomicInteger.incrementAndGet`, `Queue.poll` cố ý gộp hai việc để tránh race.

| Quy tắc | Ghi chú |
| --- | --- |
| **Nhỏ** | ~40 dòng, một `switch`, ≤ 3 tham số, hơn thì gom `record` |
| **Ưu tiên hàm thuần** | cùng input cùng output; mẫu "lõi thuần, vỏ có I/O" |
| **Tránh lồng sâu** | cả `if` lẫn callback |
| **DRY** | về **tri thức**, không về **ký tự** |

:::tradeoff[DRY và abstraction sai]{level=senior}
- **Gộp sớm**: hàm chung mọc cờ boolean, nhánh `if (isForAdmin)`.
- **Rule of three**: lần ba mới gộp, khi thấy phần chung thật.
- **Luôn gộp ngay**: hằng số và quy tắc nghiệp vụ (ngưỡng vận chuyển, công thức thuế).
:::

- Stepdown rule cho người đọc dừng ở mức chi tiết mình cần. Không có side effect bất ngờ.
- Tách query và command của primitive đồng thời là có race condition giữa lúc hỏi và lúc làm; CQS không dành cho primitive đồng thời.
- "40 dòng, tối đa 3 tham số" chỉ là heuristic: hàm 60 dòng tuần tự không lồng có thể dễ đọc hơn năm hàm 12 dòng nhảy qua lại. Dấu hiệu thật cần tách: comment `// bước 2` chia khúc, hoặc lồng sâu.
- Hàm thuần không đọc đồng hồ, không gọi database: test bằng một `assertEquals`, chạy song song an toàn.
- Hai đoạn giống nhau nhưng đổi vì hai lý do khác nhau thì không phải trùng lặp.
- Gộp sớm hỏng vì hai nơi gọi về sau cần khác nhau, thành abstraction sai không ai dám sửa. Sandi Metz: trùng lặp rẻ hơn nhiều so với abstraction sai.
- Rule of three: lần hai thấy trùng thì ghi nhận. Hằng số nghiệp vụ gộp ngay vì để lặp là change amplification chắc chắn.
::::

::::deep[Một mức trừu tượng mỗi hàm (SLAP): ví dụ `createPizza`]
Mọi câu lệnh trong hàm cùng một mức trừu tượng (SLAP, Single Level of Abstraction Principle). Hàm `createPizza` dài (tạo đế, chọn topping theo loại, chờ lò đủ nóng, nướng, đóng hộp, cắt bánh) sau refactor còn ba bước:

```java
static Pizza createPizza(Order order) {
    Pizza pizza = prepare(order);
    bake(pizza);
    box(pizza);
    return pizza;
}

static Pizza prepare(Order order) {
    Pizza pizza = new Pizza(order.size());
    pizza.toppings = toppingsFor(order.kind());   // switch theo VEG/MEAT
    return pizza;
}
```

Nhiệt độ và vòng chờ lò nằm trong `bake`, như mục lục chỉ ghi tên chương.
::::

::::deep[Luồng điều khiển: guard clause, hàm phụ và cognitive complexity]
Chặn trường hợp biên ở đầu hàm, và tách phần rẽ nhánh ra hàm phụ. Guard clause kiểm tra ở đầu hàm rồi return hoặc ném ngay, thay chuỗi `if / else if / else` giấu happy path trong `else`. Bản "trước" của `createBooking`:

```java
// Trước: happy path bị đẩy vào else, lỗi chỉ được in ra rồi trả null
public Booking createBooking(User user, Seat seat) {
    if (user.getStatus() == false) {
        System.out.println("User is not active");
    } else if (seat.isBooked() == true) {
        System.out.println("Seat is already booked");
    } else {
        return new Booking(user.id(), seat.number());
    }
    return null;
}
```

:::pitfall[Guard clause ném `RuntimeException` chung chung thì người gọi không xử lý được]{level=mid}
Ném `new RuntimeException("User is not active")` thì `@RestControllerAdvice` không phân biệt lỗi nghiệp vụ với bug, không trả được 409. Dùng exception theo domain (`SeatAlreadyBookedException`).
:::

- Bản "sau" hay gặp ném `RuntimeException`. Exception theo domain mang dữ liệu có cấu trúc. Exception chung chung làm mất ranh giới: 409 cho "ghế đã đặt", 500 cho lỗi thật. Luồng vẫn phẳng, nhưng người gọi không xử lý được.
- `== false`, `== true` với boolean là thừa và dễ gõ nhầm thành `=`; viết `!user.active()`.

Tách rẽ nhánh ra hàm phụ có tên: tổng không giảm, nhưng **mỗi chỗ** nhìn vào nhỏ hơn. Điều kiện dài thành method có tên (`isEligibleForRefund(order)`); chuỗi `if / else if` trên một biến thành `switch` biểu thức.

Theo bài "Write Clean Code to Reduce Cognitive Load" (Google Testing Blog, 2023): vòng `while` chứa `if / else if` và một `if` có `break` (5 cấu trúc, 9 cạnh) khó nhớ hơn vòng lặp gọi một hàm phụ (3 cấu trúc, 5 cạnh) cộng hàm phụ (2 cấu trúc, 4 cạnh). Ví dụ tương tự:

```java
// Trước: một vòng lặp vừa chọn cách phục vụ, vừa xử lý cảnh báo
for (Room r : rooms) {
    if (!r.occupied()) continue;
    if (r.vip()) {
        log.add("warm");
    } else if (r.guestOnPhone()) {
        log.add("quiet");
    }
    if (r.hasAllergyRisk()) {
        log.add("alert");
        break;
    }
}

// Sau: vòng lặp kể câu chuyện, hàm phụ giữ phần chọn lựa
for (Room room : rooms) {
    if (!room.occupied()) continue;
    comfortAction(room).ifPresent(log::add);
    if (room.hasAllergyRisk()) {
        log.add("alert");
        break;
    }
}

static Optional<String> comfortAction(Room room) {
    if (room.vip()) return Optional.of("warm");
    if (room.guestOnPhone()) return Optional.of("quiet");
    return Optional.empty();
}
```

Mình chạy hai phiên bản trên 2.000 bộ phòng sinh ngẫu nhiên và so sánh: giống nhau hoàn toàn. Refactor luồng điều khiển nên luôn kèm phép so sánh tự động cũ với mới.

:::til[Cognitive complexity khác cyclomatic complexity]{level=mid}
| | Cyclomatic (McCabe, 1976) | Cognitive (SonarSource, 2017) |
| --- | --- | --- |
| Đếm | đường đi độc lập: mỗi `if`, `case`, `&&` +1 | mỗi cấu trúc +1, **cộng thêm theo độ sâu lồng** |
| Đo | **số test cần có** | **độ khó đọc** |
| Lưu ý | `switch` 10 nhánh phẳng = 10 `if` lồng | `else if`, chuỗi `&&` tính một lần |

Rule `java:S3776` của Sonar cảnh báo khi vượt 15; đặt trong CI để "đừng lồng sâu" thành kiểm tra tự động.
:::
::::

## 5. Làm việc với AI

**Ý chính:** AI lặp lại quy ước nó thấy: codebase nhất quán thì AI viết đúng, lộn xộn thì AI nhân lộn xộn lên.

**Giao cho AI:** đề xuất vài tên để bạn chọn, tách hàm dài, viết test so sánh cũ với mới trước khi refactor, giải thích cảnh báo Sonar. Đổi tên cả repo thì dùng refactor của IDE.

**Làm codebase dễ đọc cho AI:** ghi quy ước vào file agent đọc (`AGENTS.md`, `CLAUDE.md`), để linter và compiler báo lỗi trong CI (`java:S3776`, `sealed`). Lỗi máy báo thì agent đọc được và tự sửa; lời dặn trong đầu bạn thì không.

**Tự kiểm trong code AI viết:**

- [ ] Tên mới nói được `true` nghĩa là gì, và dùng đúng từ vựng sẵn có (`find`, không thêm `fetch`).
- [ ] Không có abstraction "để sau này mở rộng": interface một implementation, tham số cờ boolean.
- [ ] Hằng số nghiệp vụ không còn lặp: tìm giá trị cũ trên cả repo.
- [ ] PR ghi "chỉ refactor" thì hành vi giữ nguyên; thay đổi hành vi phải nêu rõ và tách commit.
- [ ] Exception theo domain, không phải `RuntimeException` chung.
- [ ] Có phép so sánh tự động cũ với mới, không chỉ "test vẫn xanh".

Ở mức cả repo (AGENTS.md, test nhanh, quy ước kiểm bằng ArchUnit): [Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent).

**Prompt mẫu:**

```text
Refactor hàm shippingFee bên dưới cho dễ đọc, không đổi hành vi.
Quy ước repo: guard clause, exception theo domain, hằng số nghiệp vụ là static final.
Trước khi sửa: viết test so sánh hàm cũ và mới trên mọi tổ hợp input (liệt kê các tổ hợp).
Sau khi sửa: liệt kê MỌI khác biệt hành vi, kể cả với input null hay không hợp lệ.
Không tạo interface hay class mới.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán, không luyện gõ: duyệt bản AI viết và chọn thiết kế.

### Bài 1: Duyệt một refactor "không đổi hành vi"

AI refactor hàm tính phí vận chuyển lồng bốn tầng dưới đây, mô tả PR: "Refactor thuần, không đổi hành vi". Tìm chỗ hành vi đổi, quyết định giữ hay bỏ, viết lại mô tả PR.

```java
static long feeNested(Cart c) {
    long fee = 0;
    if (c != null) {
        if (c.country().equals("VN")) {
            if (c.subtotal() >= 500_000) {
                fee = 0;
            } else {
                if (c.member()) fee = 15_000; else fee = 30_000;
            }
            if (c.express()) fee = fee + 20_000;
        } else {
            fee = 200_000;
            if (c.express()) fee = fee + 100_000;
        }
    } else {
        fee = -1;
    }
    return fee;
}
```

::::deep[Bản AI viết và lời giải Bài 1]
```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;

static long shippingFee(Cart cart) {
    Objects.requireNonNull(cart, "cart");
    if (!cart.country().equals("VN")) return 200_000 + (cart.express() ? 100_000 : 0);
    return domesticBaseFee(cart) + (cart.express() ? 20_000 : 0);
}

static long domesticBaseFee(Cart cart) {
    if (cart.subtotal() >= FREE_SHIPPING_THRESHOLD) return 0;
    return cart.member() ? 15_000 : 30_000;
}
```

Mình chạy cả hai hàm trên 40 tổ hợp (5 mức subtotal quanh ngưỡng, 2 quốc gia, thành viên hay không, express hay không): giống hệt.

Có **một thay đổi hành vi**: giỏ null giờ ném `NullPointerException` thay vì trả `-1`. Nên giữ, vì giá trị đặc biệt `-1` cho phí là bug chờ xảy ra (ai đó cộng nó vào tổng tiền). Nhưng mô tả "không đổi hành vi" là sai: thay đổi kiểu này phải nêu rõ trong PR và tách commit riêng, không lẫn vào commit "chỉ refactor".
::::

### Bài 2: Chọn tên trong ba đề xuất

Đổi tên hàm sau để bỏ được comment. AI đề xuất: `getUsers(List<User> l, int d)`, `filterActiveUsers(List<User> users, int days)`, `activeUsersLoggedInWithin(List<User> users, Duration window, LocalDate today)`. Chọn một, giải thích, sửa cả thân hàm.

```java
// trả về list user active đã login trong d ngày
List<User> get(List<User> l, int d) {
    List<User> r = new ArrayList<>();
    for (User u : l) if (u.getS() == 1 && u.getLl().isAfter(LocalDate.now().minusDays(d))) r.add(u);
    return r;
}
```

::::deep[Lời giải Bài 2]
Chọn đề xuất thứ ba:

```java
List<User> activeUsersLoggedInWithin(List<User> users, Duration window, LocalDate today) {
    LocalDate cutoff = today.minusDays(window.toDays());
    return users.stream()
            .filter(User::isActive)
            .filter(user -> user.lastLoginDate().isAfter(cutoff))
            .toList();
}
```

`getS() == 1` (magic number) thành `isActive()`, `int d` thành `Duration` để kiểu tự nói đơn vị, `LocalDate.now()` thành tham số `today` để hàm thuần và test được. Comment trở nên thừa. `filterActiveUsers` bỏ mất điều kiện đăng nhập; `getUsers` không nói gì.
::::

### Bài 3: Chọn giữa hai thiết kế

Bộ sinh SQL đang có class sinh `SELECT`, giờ cần thêm `UPDATE`. AI đưa hai phương án: (A) `UpdateGenerator extends SelectGenerator`; (B) `sealed interface SqlStatement` với các `record` anh em. Chọn một, giải thích; rồi nêu trường hợp nên dùng interface mở thay vì `sealed`.

::::deep[Lời giải Bài 3: class anh em, Liskov và expression problem]
**SRP qua cái tên:** tên tự nhiên nhất là `OrderManager`, `OrderHelper` hoặc cần chữ "And" thì class ôm nhiều việc. **Open-Closed:** class `A` đang sinh `SELECT`, giờ cần sinh `UPDATE`; cách giải hay gặp là `B extends A`.

:::pitfall[Thêm loại câu lệnh SQL bằng cách cho class mới kế thừa class cũ]{level=mid}
`UpdateGenerator extends SelectGenerator` nói "UPDATE **là một** SELECT": sai nghĩa, phá Liskov Substitution. *Clean Code* dùng lớp cha `Sql` với class **anh em** `SelectSql`, `UpdateSql`, `InsertSql`.
:::

Java 21 gọn nhất là `sealed interface` (chỉ cho một danh sách class cài đặt cố định) cộng `record`:

```java
sealed interface SqlStatement permits Select, Update {
    String toSql();
}

record Select(String table, List<String> columns, String where) implements SqlStatement {
    public String toSql() {
        String sql = "SELECT " + String.join(", ", columns) + " FROM " + table;
        return where == null ? sql : sql + " WHERE " + where;
    }
}

record Update(String table, Map<String, String> assignments, String where) implements SqlStatement {
    Update {
        if (where == null || where.isBlank()) {
            throw new IllegalArgumentException("UPDATE without WHERE is not allowed");
        }
    }
    public String toSql() {
        String set = assignments.entrySet().stream()
                .map(e -> e.getKey() + " = " + e.getValue())
                .collect(Collectors.joining(", "));
        return "UPDATE " + table + " SET " + set + " WHERE " + where;
    }
}
```

Thêm `Delete` thì compiler chỉ ra mọi `switch` chưa xử lý, thay vì unknown unknowns.

- Ví dụ class `A` (hằng số `DOMAIN`, `PORT`, field `static String name` thay đổi được, `method1()` đến `method4()`) không đặt được tên tốt vì không có trách nhiệm rõ.
- Phá Liskov vì chỗ nhận `SelectGenerator` giờ có thể nhận object sinh `UPDATE`. Class con còn thừa hưởng thứ của SELECT (cột, `ORDER BY`, `LIMIT`).
- Thêm `Delete` là change amplification có compiler chỉ đường. Ví dụ gốc trong *Clean Code* của Robert C. Martin: `Sql` là lớp cha trừu tượng; thêm loại câu lệnh là thêm một class anh em, không sửa class cũ.
- `Update` tự từ chối thiếu `WHERE` trong compact constructor. Rẽ nhánh theo loại thì dùng `switch (statement) { case Select s -> ...; case Update u -> ...; }`, không cần `default`.

:::tradeoff[Sealed interface hay interface mở cho các biến thể]{level=senior}
- **Sealed + switch theo pattern**: tập biến thể cố định và do bạn sở hữu (loại câu lệnh, trạng thái đơn hàng, kết quả thanh toán). Thêm biến thể thì compiler chỉ mọi chỗ cần sửa; thêm thao tác mới (một `switch` mới) không đụng các record.
- **Interface mở + polymorphism**: tập biến thể do người khác mở rộng (plugin, strategy đăng ký qua Spring). Thêm biến thể không sửa code cũ, nhưng thêm thao tác thì phải sửa mọi implementation.
- Đây là "expression problem" kinh điển: chọn theo trục nào thay đổi thường xuyên hơn.
:::
::::

## Ghi nhớ

- [ ] Code bẩn chỉ rẻ vài tuần đầu; code dễ đọc để giảm chi phí thay đổi, cho cả người lẫn AI.
- [ ] Ba triệu chứng: change amplification, cognitive load, unknown unknowns; nhất quán hơn "đúng nhất".
- [ ] Đặt tên boolean theo câu hỏi; `checkX()` trả boolean là tên tồi.
- [ ] CQS cho code nghiệp vụ; `putIfAbsent` cố ý gộp hai việc để tránh race.
- [ ] DRY là tri thức: rule of three, hằng số nghiệp vụ gộp ngay.
- [ ] Biến thể mới là class anh em (`sealed interface`); guard clause ném exception theo domain.
- [ ] Duyệt refactor của AI: tìm mọi thay đổi hành vi, đòi phép so sánh cũ với mới.

Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet), checklist theo rủi ro và cổng kiểm tự động cho PR do agent mở.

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
