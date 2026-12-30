---
title: "Design pattern qua refactor: Strategy"
description: "Thêm chế độ chỉ đồng bộ qua Wi-Fi phải sửa bốn method, lần trước sót một cái và dữ liệu chạy qua 4G của khách. Tách cách đồng bộ ra bằng Strategy, rồi xem ai là người chọn, và lúc nào if/else vẫn tốt hơn."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [strategy-pattern, open-closed-principle, functional-interface, refactoring]
---

> Cụm bài **Design pattern qua refactor**: **1. Strategy** · [2. Template Method và composition](/posts/template-method-va-composition) · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

:::summary
Khi nhiều method cùng hỏi một câu, như đang online hay offline, hãy tách mỗi cách làm thành một object rồi để một nơi duy nhất chọn. Đó là Strategy. Câu hỏi vẫn còn, chỉ là giờ nó được hỏi đúng một lần. Hai ba nhánh ngắn ít đổi thì cứ để `if/else`.
:::

::::sheet
### Code smell và design pattern tương ứng
Chỉ dùng pattern khi code đã có **code smell**, tức dấu hiệu thiết kế có vấn đề. Dùng khi chưa có smell là over-engineering.

| Smell | Pattern |
| --- | --- |
| Cùng một `if` theo chế độ ở nhiều method | Strategy |
| Cùng thứ tự bước, chỉ khác vài bước | Template Method |
| Một class gọi trực tiếp mọi bên quan tâm | Observer |
| Interface của thư viện không khớp code mình | Adapter |

### Strategy: mỗi cách làm là một class
Dùng **Strategy** khi nhiều method cùng kiểm tra một điều kiện như `online`. Mỗi cách làm thành một class chung interface, còn context giữ một tham chiếu và gọi qua nó.

```mermaid
flowchart TD
  M["DataSyncManager (context)"] -->|"strategy.sync(data)"| S["SyncStrategy"]
  S --> C["CloudSync: đẩy lên cloud"]
  S --> L["LocalSync: lưu tạm trên máy"]
  S --> D["Lambda: dry-run"]
```

### Chọn strategy ở một nơi duy nhất
Code vẫn phải quyết định dùng strategy nào. Hãy đặt quyết định đó ở một nơi, đừng lặp lại ở mọi nơi gọi.

- Cố định cho cả server thì dùng `@ConditionalOnProperty`, đổi phải restart.
- Khác nhau theo request thì tra registry theo key.
- Đổi theo trạng thái mạng thì dùng Observer báo cho context.
- Registry phải xử lý cả key lạ.

### Viết và ghép strategy bằng lambda
Interface có một method trừu tượng là **functional interface**, nên lambda dùng làm strategy được. Muốn ghép nhiều strategy thì viết một hàm gọi chúng, không cần thêm class.

```java
@FunctionalInterface
interface DiscountPolicy {
  BigDecimal discount(BigDecimal sub, int nights);

  static DiscountPolicy bestOf(
      List<DiscountPolicy> ps) {
    return (sub, n) -> ps.stream()
        .map(p -> p.discount(sub, n))
        .max(BigDecimal::compareTo)
        .orElse(BigDecimal.ZERO);
  }
}
```

### Chọn strategy theo key trong Spring
Spring inject mọi bean cùng interface vào một `List`, rồi service dựng `Map` theo key. `toUnmodifiableMap` ném lỗi khi trùng key, nên app dừng ngay lúc khởi động.

```java
public ShippingCalculator(List<FeeStrategy> all) {
  this.strategies = all.stream().collect(
      Collectors.toUnmodifiableMap(
          FeeStrategy::carrier, s -> s));
}
// key lạ: ném IllegalArgumentException
```

### Ghi nhớ
- Dùng `if/else` cho 2–3 nhánh không đổi.
- Dùng enum có method khi tập lựa chọn đã đóng.
- Dùng Strategy khi còn thêm lựa chọn hoặc cần inject.
- Strategy dùng chung phải **stateless**.
### Điểm phỏng vấn
- Khi nào nên tách Strategy? → Khi nhiều method lặp lại cùng một điều kiện.
- Strategy có xoá được `if` không? → Không, nó gom quyết định về một nơi.
- Chọn strategy theo key trong Spring thế nào? → Inject `List`, dựng `Map`, kiểm tra lúc khởi động.
### Lỗi thường gặp
- Strategy là singleton bean mà giữ state thì dữ liệu các user lẫn vào nhau.
- Trả tiền giảm là số âm làm nơi gọi trừ nhầm thành cộng.
- Tạo interface chỉ có một implementation, hoặc Strategy cho hai nhánh không đổi.
::::

Bộ đồng bộ dữ liệu có một cờ `online`, và câu `if (online)` xuất hiện trong cả `sync()`, `retry()`, `conflict()` lẫn `progress()`. Lần trước thêm chế độ mới, người sửa nhớ ba chỗ và quên `retry()`. Dữ liệu được đẩy đi bằng 4G, khách trả tiền dung lượng. Giờ có yêu cầu thêm chế độ "chỉ qua Wi-Fi", tức là lại phải sửa đủ bốn chỗ.

## Tách if/else lặp lại thành Strategy pattern

**Cho mỗi cách đồng bộ một class, chung một interface. Thêm chế độ Wi-Fi là thêm một class mới, `CloudSync` đang chạy ổn không phải sửa.**

Ví dụ rút gọn còn `sync()`, ba method kia làm y như vậy:

```java
interface SyncStrategy { void sync(String data); }

final class CloudSync implements SyncStrategy {
    public void sync(String data) { System.out.println("upload to cloud: " + data); }
}

final class DataSyncManager {
    private volatile SyncStrategy strategy;               // context: chỉ giữ một tham chiếu
    DataSyncManager(SyncStrategy s) { this.strategy = s; }
    void use(SyncStrategy s) { this.strategy = s; }
    void sync(String data) { strategy.sync(data); }
}

var manager = new DataSyncManager(new CloudSync());
manager.sync("prefs");                                     // upload to cloud: prefs
manager.use(data -> System.out.println("dry-run: " + data));  // lambda cũng là strategy
manager.sync("logs");                                      // dry-run: logs

// Composite: ghép strategy, không cần class hierarchy
DiscountPolicy best = (subtotal, nights) -> longStay.discount(subtotal, nights).max(promo.discount(subtotal, nights));
```

- Interface có một method thì truyền lambda được, như dòng `dry-run`. Luật dài, cần tên và test riêng thì vẫn viết thành class.
- Dòng cuối ghép hai chính sách giảm giá, lấy mức cao hơn, không cần thêm class.
- `volatile` là vì trạng thái mạng thường đổi ở thread khác. Thiếu nó, thread đang đồng bộ có thể cứ dùng strategy cũ.
- Trước khi xoá `if` cũ, cho cả hai bản chạy cùng một bộ input rồi so kết quả. Việc này giao cho AI được.

## Chọn strategy theo mạng, cấu hình hoặc request

**Code vẫn phải quyết định dùng strategy nào, nhưng quyết định đó giờ chỉ nằm ở một nơi.**

| Lựa chọn thay đổi theo | Chọn ở đâu |
| --- | --- |
| Trạng thái mạng | Nơi nghe mạng gọi `use(...)`, làm bằng [Observer](https://steelreed.com/posts/observer-pattern-va-spring-event/) |
| Cấu hình, cố định cho cả server | Lúc khởi động, bằng `@ConditionalOnProperty` |
| Từng request, ví dụ phí ship tuỳ hãng | `EnumMap` theo hãng, gom từ mọi bean `FeeStrategy` |

Dòng cuối là trường hợp hay gặp nhất trên backend:

```java
ShippingCalculator(List<FeeStrategy> all) {
    all.forEach(s -> {
        if (strategies.put(s.carrier(), s) != null) throw new IllegalStateException("duplicate " + s.carrier());
    });
    for (Carrier c : Carrier.values())
        if (!strategies.containsKey(c)) throw new IllegalStateException("missing " + c);
}
```

Khai trùng hay thiếu một hãng thì app không khởi động được, vẫn tốt hơn là để đơn hàng lỗi khi đang phục vụ khách.

Bean trong Spring mặc định là một object dùng chung cho mọi request. Strategy đừng giữ dữ liệu của người dùng trong field, cần gì thì nhận qua tham số (xem bài tập 1).

## Khi nào dùng if/else hoặc enum thay Strategy

**Chỉ tách Strategy khi tập lựa chọn còn mở hoặc có nhánh cần dependency riêng. Còn lại thì `if` hoặc enum gọn hơn.**

```mermaid
flowchart TD
  SM["Smell: cùng câu hỏi lặp lại"] --> Q{"Tập lựa chọn?"}
  Q -->|"2–3 nhánh không đổi"| IF["if/else"]
  Q -->|"tập đóng"| EN["Enum có method"]
  Q -->|"tập mở / có dependency"| ST["Strategy"]
  ST --> SP["Spring: List → Map, kiểm lúc khởi động"]
```

Với tập đóng như trạng thái đơn hàng, enum có abstract method để tất cả ở một file và compiler bắt mỗi hằng cài đủ. Enum không inject được dependency, nên nhánh nào cần HTTP client hay API key riêng thì sang Strategy.

Mình đợi tới lần thứ hai, thứ ba có người thêm cùng kiểu nhánh rồi mới tách, vì tách sớm dễ chọn sai phần cần tách. Interface có đúng một implementation chỉ bắt người đọc mở thêm một file.

## Bài tập

### Bài 1: Tìm lỗi trong strategy `LocalSync` dùng chung

AI biến `LocalSync` thành `@Component` rồi inject vào `DataSyncManager` cho mọi người dùng, ghi "đúng Strategy, dễ test". Người dùng A thấy dữ liệu của B trong hàng đợi offline, thỉnh thoảng còn có `ArrayIndexOutOfBoundsException` không rõ từ đâu. Tìm lỗi và sửa.

```java
@Component
final class LocalSync implements SyncStrategy {
    private final List<String> pending = new ArrayList<>();
    public void sync(String data) { pending.add(data); }
}
```

::::deep[Lời giải Bài 1]
Cả app chỉ có một object `LocalSync`, nên `pending` của A và B là cùng một danh sách. `ArrayList` lại không an toàn khi nhiều thread cùng ghi: nhiều request gọi `add` một lúc làm hỏng mảng bên trong, sinh ra `ArrayIndexOutOfBoundsException`.

Sửa: strategy không giữ gì trong field. Hàng đợi tách theo người dùng và nằm ở nơi bền, như bảng `pending_sync(user_id, payload)` hoặc bộ nhớ trên máy khách. Method thành `sync(userId, data)` và ghi vào hàng đợi của đúng người.
::::

### Bài 2: Chọn giữa enum và Strategy

Phí ship có ba hãng: nhanh 30.000đ + 8.000đ/kg; tiết kiệm 15.000đ + 500đ/km, miễn phí từ 500.000đ; tự đến lấy miễn phí. Năm sau dự kiến thêm 4 hãng, mỗi hãng có API báo giá riêng. AI đưa (A) enum `Carrier` có abstract method `fee(Parcel)`; (B) interface `FeeStrategy` với registry trong Spring. Bạn chọn cái nào, và khi nào thì đổi ý?

::::deep[Lời giải Bài 2]
Chọn B. Hãng mới cần HTTP client và API key riêng, thứ enum không inject được, và danh sách hãng còn dài thêm. Registry kiểm trùng và thiếu lúc khởi động, thêm hãng là thêm một bean.

Chọn A nếu danh sách hãng cố định và phí chỉ là công thức. Compiler bắt cài đủ mọi hằng, code nằm ở một file, không cần Spring.

Cách nào cũng nên làm tròn tiền ở một chỗ (`setScale(0, HALF_UP)` cho VND) và có test so với hàm cũ.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| code smell | /kəʊd smel/ | dấu hiệu code có vấn đề thiết kế | "The smell was the same `if (online)` check repeated in every method." |
| strategy | /ˈstrætədʒi/ | một cách làm có thể thay thế | "Each carrier's fee rule is a strategy registered by its type." |
| open/closed principle | /ˈəʊpən kləʊzd ˈprɪnsəpl/ | mở để mở rộng, đóng để sửa đổi | "Adding a carrier is a new class, which keeps the calculator closed for modification." |
| registry | /ˈredʒɪstri/ | bảng tra từ key tới implementation | "The registry fails at startup if a type has no handler." |
| characterization test | /ˌkærəktəraɪˈzeɪʃn test/ | test ghi lại hành vi hiện có trước khi refactor | "I wrote characterization tests before touching the legacy method." |
| over-engineering | /ˌəʊvər ˌendʒɪˈnɪərɪŋ/ | thiết kế phức tạp hơn mức cần | "A strategy interface with one implementation is over-engineering." |
| indirection | /ˌɪndɪˈrekʃn/ | tầng gián tiếp | "Every pattern adds a level of indirection, so it has to earn its keep." |
| stateless | /ˈsteɪtləs/ | không giữ trạng thái giữa các lần gọi | "Shared strategies must be stateless because beans are singletons." |
| composite strategy | /ˈkɒmpəzɪt ˈstrætədʒi/ | strategy ghép từ nhiều strategy khác | "`bestOf` is a composite strategy that returns the biggest discount." |
