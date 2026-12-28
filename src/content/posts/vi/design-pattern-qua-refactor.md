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
### Đọc pattern từ smell
Mỗi pattern đi qua bốn câu hỏi: **smell** là gì, refactor thế nào, được gì, mất gì. Áp pattern khi chưa có smell là **over-engineering**.

| Smell | Pattern |
| --- | --- |
| Cùng `if` theo "chế độ" ở nhiều method | Strategy |
| Cùng thứ tự bước, khác vài bước | Template Method |
| Gọi trực tiếp mọi bên quan tâm | Observer |
| Interface thư viện không khớp | Adapter |

### Tách "cách làm" thành interface
Smell không phải "có `if`", mà là **cùng một câu hỏi** (`online?`) bị hỏi ở nhiều nơi. Mỗi cách thành một class; **context** chỉ giữ một tham chiếu và gọi thẳng.

```mermaid
flowchart TD
  M["DataSyncManager (context)"] -->|"strategy.sync(data)"| S["SyncStrategy"]
  S --> C["CloudSync: đẩy lên cloud"]
  S --> L["LocalSync: lưu tạm trên máy"]
  S --> D["Lambda: dry-run"]
```

### Strategy chỉ dời chỗ rẽ nhánh
Quyết định "dùng strategy nào" vẫn phải xảy ra ở đâu đó. Đặt nó ở **một chỗ duy nhất**, đừng lặp lại ở mọi nơi gọi.

- Lúc khởi động: `@ConditionalOnProperty`, đổi phải restart
- Theo request: registry tra theo key, xử lý key lạ
- Theo trạng thái (mạng, flag): Observer báo cho context
- Tránh: quyết định rải ở nhiều nơi gọi

### Lambda là strategy
Interface một method là **functional interface**, nên lambda là một strategy. Ghép strategy (**composite**) chỉ cần code bình thường, không cần class hierarchy.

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

### Strategy trong Spring
Spring inject mọi bean cùng interface thành **`List`**; service dựng `Map` theo key. `toUnmodifiableMap` ném lỗi khi trùng key, nên lỗi cấu hình lộ ra **lúc khởi động**.

```java
public ShippingCalculator(List<FeeStrategy> all) {
  this.strategies = all.stream().collect(
      Collectors.toUnmodifiableMap(
          FeeStrategy::carrier, s -> s));
}
// key lạ: ném IllegalArgumentException
```

### Ghi nhớ
- `if/else` cho 2–3 nhánh không đổi.
- Enum có method cho tập đóng trong cùng module.
- Strategy cho tập mở, có dependency, cần mock.
- Strategy dùng chung phải stateless.
### Điểm phỏng vấn
- Khi nào nên tách Strategy? → Cùng câu hỏi lặp ở nhiều method.
- Strategy có xoá được `if`? → Không, chỉ dời quyết định về một chỗ.
- Chọn strategy theo key trong Spring? → Inject `List`, dựng `Map`, kiểm tra lúc khởi động.
### Lỗi thường gặp
- Strategy có state làm singleton bean: dữ liệu các user trộn nhau.
- Tiền giảm là số âm, người đọc trừ nhầm ra giá cao hơn.
- Interface chỉ một implementation, strategy hai nhánh không bao giờ đổi.
::::

Bộ đồng bộ dữ liệu có một cờ `online`, và câu `if (online)` xuất hiện trong cả `sync()`, `retry()`, `conflict()` lẫn `progress()`. Lần trước thêm chế độ mới, người sửa nhớ ba chỗ và quên `retry()`. Dữ liệu được đẩy đi bằng 4G, khách trả tiền dung lượng. Giờ có yêu cầu thêm chế độ "chỉ qua Wi-Fi".

Có một câu `if` thì chẳng sao. Đáng ngại là bốn method cùng hỏi một câu, nên thêm chế độ nào cũng có bốn cơ hội để quên.

## Thôi hỏi, chỉ gọi

Cho mỗi cách đồng bộ một class, chung một interface. `DataSyncManager` giữ đúng một object và gọi nó. Ví dụ dưới đây rút gọn còn `sync()`, ba method kia làm y như vậy.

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

Đó là Strategy. Chế độ Wi-Fi giờ là một class mới, `CloudSync` đang chạy ổn không phải mở ra. Vì interface chỉ có một method, bạn đưa thẳng lambda vào cũng được, như dòng `dry-run`. Dòng cuối ghép hai chính sách giảm giá thành một, lấy mức cao hơn, mà không cần thêm class nào. Luật dài, cần tên và test riêng, thì vẫn nên viết thành class.

Field `strategy` có `volatile` vì trạng thái mạng thường đổi ở một thread khác. Thiếu nó, thread đang đồng bộ có thể cứ dùng strategy cũ.

Trước khi xoá đoạn `if` cũ, cho cả hai bản chạy trên cùng một bộ input rồi so kết quả. Việc tách nhánh và viết test so sánh này giao cho AI được.

## Câu hỏi dời đi đâu

`if (online)` không biến mất. Vẫn phải có ai đó quyết định dùng cái nào, và cái được là giờ chỉ còn một chỗ. Với bộ đồng bộ này, đó là nơi nghe trạng thái mạng: mạng đổi thì nó gọi `use(...)`, làm bằng [Observer](https://steelreed.com/posts/observer-pattern-va-spring-event/). Nếu lựa chọn cố định cho cả server thì chọn lúc khởi động bằng `@ConditionalOnProperty`.

Trên backend, trường hợp hay gặp nhất là mỗi request một kiểu, ví dụ phí ship tuỳ hãng. Spring gom giúp mọi bean `FeeStrategy`, mình xếp chúng vào một `EnumMap` theo hãng:

```java
ShippingCalculator(List<FeeStrategy> all) {
    all.forEach(s -> {
        if (strategies.put(s.carrier(), s) != null) throw new IllegalStateException("duplicate " + s.carrier());
    });
    for (Carrier c : Carrier.values())
        if (!strategies.containsKey(c)) throw new IllegalStateException("missing " + c);
}
```

Khai trùng hay thiếu một hãng thì app không khởi động được, đỡ hơn nhiều so với một đơn hàng lỗi lúc nửa đêm.

Bean trong Spring mặc định chỉ có một object cho cả app, mọi request dùng chung. Vì vậy strategy đừng giữ dữ liệu của người dùng trong field, cần gì thì nhận qua tham số. Bài tập đầu tiên cho thấy quên điều này thì ra sao.

## Khi nào khỏi cần Strategy

```mermaid
flowchart TD
  SM["Smell: cùng câu hỏi lặp lại"] --> Q{"Tập lựa chọn?"}
  Q -->|"2–3 nhánh không đổi"| IF["if/else"]
  Q -->|"tập đóng"| EN["Enum có method"]
  Q -->|"tập mở / có dependency"| ST["Strategy"]
  ST --> SP["Spring: List → Map, kiểm lúc khởi động"]
```

Hai ba nhánh ngắn, nằm một chỗ, cả năm không đổi thì để nguyên `if`. Nếu tập lựa chọn đã đóng, như trạng thái đơn hàng, thì enum có abstract method gọn hơn: tất cả ở một file, và compiler bắt mỗi hằng phải cài đủ. Enum chịu thua ở chỗ không inject được gì vào nó, nên khi một nhánh cần HTTP client hay API key riêng thì sang Strategy.

Mình thường đợi tới lần thứ hai, thứ ba có người thêm cùng một kiểu nhánh rồi mới tách. Tách sớm hay đoán sai chỗ cắt. Một interface có đúng một implementation, thêm vào "để sau này mở rộng", chỉ là thêm một chỗ phải nhảy qua khi đọc.

## Bài tập

### Bài 1: Duyệt `LocalSync` AI viết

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
