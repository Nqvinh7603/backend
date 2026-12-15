---
title: "Design pattern qua refactor: Strategy"
description: "Học Strategy bằng cách refactor một bộ đồng bộ dữ liệu đầy if/else: smell ban đầu, từng bước tách interface, strategy bằng lambda và functional interface, chọn strategy trong Spring bằng registry, và các bẫy về state, thread-safety và làm tròn tiền."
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
```mermaid
flowchart TD
  SM["Smell: cùng câu hỏi lặp lại"] --> Q{"Tập lựa chọn?"}
  Q -->|"2–3 nhánh không đổi"| IF["if/else"]
  Q -->|"tập đóng"| EN["Enum có method"]
  Q -->|"tập mở / có dependency"| ST["Strategy"]
  ST --> SP["Spring: List → Map, kiểm lúc khởi động"]
```

- Smell của Strategy: **cùng một câu hỏi** (`online?`, loại gì?) bị hỏi lại ở nhiều method.
- Strategy = tách "cách làm" thành interface, mỗi cách một class; context chỉ giữ một tham chiếu.
- Strategy chỉ **dời** chỗ rẽ nhánh: quyết định nằm ở một chỗ (cấu hình, registry, Observer).
- Interface một method là functional interface: lambda là strategy và ghép được (composite).
- Strategy có state làm singleton bean dùng chung thì dữ liệu các user trộn nhau.

**Đọc tiếp nếu:** code của bạn có cùng một `if (mode == ...)` ở ba method trở lên, hoặc bạn sắp duyệt một "Strategy" AI tạo.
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

## 1. Vấn đề

Bộ đồng bộ dữ liệu có cờ `online`, và cùng câu `if (online)` lặp lại trong `sync()`, `retry()`, `conflict()`, `progress()`. Thêm chế độ "chỉ qua Wi-Fi" là sửa cả bốn method đang chạy; lần trước sửa sót `retry()`, dữ liệu bị đẩy qua 4G của khách.

## 2. Ý chính

Pattern không phải thứ chủ động "áp vào": nó xuất hiện **sau** một smell cụ thể, là tên chung của một cách sửa. **Strategy** tách "cách làm" thành interface, mỗi cách một class; context giữ một tham chiếu và gọi thẳng. Thêm biến thể là thêm class, không sửa code cũ (Open/Closed). Nhưng Strategy chỉ **dời** chỗ rẽ nhánh: vẫn phải có một nơi quyết định dùng strategy nào, lúc khởi động (`@ConditionalOnProperty`), theo request (registry tra theo key), hoặc khi trạng thái đổi (Observer).

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `if/else`, `switch` | 2–3 nhánh ngắn, ít đổi, ở một chỗ | cùng câu hỏi lặp ở nhiều method |
| Enum có abstract method | tập **đóng**, cùng module (trạng thái đơn) | biến thể cần dependency riêng |
| Strategy | tập **mở**, có dependency, đổi lúc chạy, cần mock | chưa có smell: interface một implementation là over-engineering |
| Lambda làm strategy | luật ngắn, không trạng thái (giảm giá, sắp xếp) | luật dài cần tên và test riêng |

Chờ lần thứ hai, thứ ba cùng kiểu thay đổi (rule of three) rồi mới tách.

## 3. Trong Java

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

Ngôn ngữ khác: Go dùng interface ngầm định hoặc kiểu hàm (`type Pricing func(Order) Money`); TypeScript truyền hàm hoặc object có method.

::::deep[Strategy trong Spring: registry kiểm lúc khởi động]
Mỗi strategy là một bean khai báo key của nó; inject `List<FeeStrategy>`, dựng `EnumMap`, ném lỗi khi trùng hoặc thiếu để app không khởi động được với cấu hình sai.

```java
ShippingCalculator(List<FeeStrategy> all) {
    all.forEach(s -> {
        if (strategies.put(s.carrier(), s) != null) throw new IllegalStateException("duplicate " + s.carrier());
    });
    for (Carrier c : Carrier.values())
        if (!strategies.containsKey(c)) throw new IllegalStateException("missing " + c);
}
```

Strategy dùng chung giữa request nên **stateless**. Cần state theo người dùng thì truyền vào qua tham số, hoặc tạo strategy mới mỗi phiên.
::::

## 4. Làm việc với AI

**Giao cho AI:** tách `if/else` thành strategy, test so kết quả cũ và mới trên nhiều input, registry Spring kiểm trùng và thiếu.

**Tự kiểm trong code AI viết:**

- [ ] Có smell thật: cùng câu hỏi ở nhiều chỗ, hoặc tập biến thể sẽ còn tăng.
- [ ] Quyết định dùng strategy nào nằm ở một chỗ duy nhất.
- [ ] Strategy là bean singleton thì không giữ state theo người dùng.
- [ ] Registry báo lỗi lúc khởi động khi thiếu hay trùng key.
- [ ] Có test so kết quả với code cũ trước khi xoá code cũ.

## 5. Bài tập

### Bài 1: Duyệt `LocalSync` AI viết

AI biến `LocalSync` thành `@Component` để inject vào `DataSyncManager` cho mọi người dùng, ghi "đúng Strategy, dễ test". Người dùng A thấy dữ liệu của B trong hàng đợi offline, và có lúc `ArrayIndexOutOfBoundsException` không rõ nguồn. Tìm lỗi và sửa.

```java
@Component
final class LocalSync implements SyncStrategy {
    private final List<String> pending = new ArrayList<>();
    public void sync(String data) { pending.add(data); }
}
```

::::deep[Lời giải Bài 1]
- Bean singleton dùng chung cho mọi người dùng: `pending` của A và B là một danh sách.
- `ArrayList` không thread-safe; nhiều request cùng `add` làm hỏng mảng bên trong, sinh `ArrayIndexOutOfBoundsException`.
- Sửa: strategy stateless, hàng đợi tách theo người dùng và nằm ở nơi bền (bảng `pending_sync(user_id, payload)` hoặc storage trên máy khách). Strategy chỉ là "cách làm": `sync(userId, data)` ghi vào hàng đợi của đúng người.
::::

### Bài 2: Chọn giữa enum và Strategy

Phí ship có ba hãng: nhanh 30.000đ + 8.000đ/kg; tiết kiệm 15.000đ + 500đ/km, miễn phí từ 500.000đ; tự đến lấy miễn phí. Năm sau dự kiến thêm 4 hãng, mỗi hãng gọi API báo giá riêng. AI đưa (A) enum `Carrier` có abstract method `fee(Parcel)`; (B) interface `FeeStrategy` + registry Spring. Chọn, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **B**. Hãng mới cần dependency riêng (HTTP client, API key), mà enum không inject được; tập hãng cũng **mở**. Registry kiểm trùng và thiếu lúc khởi động, thêm hãng là thêm một bean.

Chọn **A** nếu tập hãng cố định và phí chỉ là công thức thuần: compiler bắt cài đủ mọi hằng, code nằm ở một file, không cần Spring. Trong cả hai cách, làm tròn tiền ở một chỗ (`setScale(0, HALF_UP)` cho VND) và có test so với hàm cũ.
::::

## Tóm tắt

- Smell của Strategy: cùng một câu hỏi lặp lại ở nhiều method.
- Strategy tách cách làm thành interface; context chỉ giữ một tham chiếu.
- Strategy dời chỗ rẽ nhánh về một nơi, không xoá nó.
- `if/else` cho vài nhánh không đổi, enum cho tập đóng, Strategy cho tập mở.
- Strategy dùng chung phải stateless; registry kiểm lúc khởi động.

Đọc thêm: [Template Method và composition](/posts/template-method-va-composition).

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
