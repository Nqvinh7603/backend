---
title: "Thứ tự khởi tạo object trong Java ra sao? Vì sao không nên gọi method override được trong constructor?"
level: mid
access: free
order: 170
subtopic: oop-basics
tags: [oop, constructor, initialization]
posts: [abstract-class-va-interface, template-method-va-composition, observer-pattern-va-spring-event]
related: [java-class-object-constructor, observer-pattern-pitfalls]
quiz:
  question: "Constructor `Parent` gọi `init()`. `Child` có field `List<String> items = new ArrayList<>()` và override `init()` gọi `items.size()`. `new Child()` thì sao?"
  options:
    - "Chạy bình thường, vì field của con luôn được gán trước"
    - "Lỗi compile, vì không được gọi method trong constructor"
    - "`NullPointerException`: `items` chưa được gán khi constructor cha chạy"
    - "`init()` của `Parent` được gọi thay cho bản của `Child`"
  answer: 2
  why: "Constructor cha chạy trước khi field của con được gán, nhưng lời gọi vẫn dispatch tới bản override của con, nên thấy `items` là `null`. Vì vậy không gọi method override được từ constructor."
---

## Trả lời ngắn

Lần đầu `new Child()`: **static của cha rồi static của con** (một lần). Sau đó với mỗi object: **instance cha → constructor cha → instance con → constructor con**.

```mermaid
flowchart TD
  A["Static cha"] --> B["Static con"]
  B -->|"mỗi object"| C["Instance cha:<br/>field, khối"]
  C --> D["Constructor cha"]
  D --> E["Instance con:<br/>field, khối"]
  E --> F["Constructor con"]
```

**3 ý phải nói:**

1. Static chạy **một lần** khi class được khởi tạo, **cha trước con**.
2. Constructor cha chạy **trước khi field của con được gán**: method override gọi từ đó thấy `null`, `0`, kể cả field `final`.
3. **Không gọi method override được từ constructor**, và không để lộ `this` ra ngoài (this escape).

## 1. Thứ tự đầy đủ là gì?

1. Static field + static block của `Parent`, rồi của `Child` (theo thứ tự viết trong file).
2. Cấp phát object, mọi field nhận giá trị mặc định (`null`, `0`, `false`).
3. Constructor `Child` gọi `super(...)` → field initializer + instance block của `Parent` → thân constructor `Parent`.
4. Field initializer + instance block của `Child` → thân constructor `Child`.

## 2. Gọi method override được trong constructor hỏng thế nào?

```java
class Parent {
    Parent() { init(); }                       // nguy hiểm
    void init() {}
}
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.add("x"); }  // NPE: items chưa được gán
}
```

## 3. "This escape" là gì?

Cùng gốc vấn đề: để lộ `this` ra ngoài trước khi constructor xong.
- `eventBus.subscribe(this)`, khởi động thread dùng `this` trong constructor.
- Thread khác có thể gọi listener **trước khi field được gán**.
- Đảm bảo hiển thị của field `final` (JMM) chỉ có khi constructor kết thúc **mà `this` không bị lộ**.

## 4. Sửa thế nào?

- **Constructor chỉ gán field**.
- Logic đa hình hoặc đăng ký: đặt trong **static factory** (`create()` tạo xong rồi mới `subscribe`), method `init()` gọi tường minh, hoặc Spring `@PostConstruct` / `SmartInitializingSingleton`.
- Bắt buộc gọi từ constructor thì method phải **`private` hoặc `final`**.

## Câu hỏi nối tiếp

- **Nguyên tắc này có tên không?** Effective Java: "Constructors must not invoke overridable methods".
- **Compiler có cảnh báo không?** Từ JDK 21, `javac -Xlint:this-escape` cảnh báo (chỉ xét class mà lớp con ở package khác kế thừa được).
- **Static block chạy khi nào?** Khi class được **initialize** (lần đầu dùng), không phải khi load.
- **Bẫy:** "Field `final` luôn có giá trị khi đọc." Đọc lúc constructor cha đang chạy vẫn thấy giá trị mặc định.

::::deep[Java 25: gán field trước super(...)]
Từ Java 25 ([JEP 513](https://openjdk.org/jeps/513), flexible constructor bodies), lớp con có thể gán field của nó **trước** `super(...)`:

```java
Child(String name) { this.name = name; super(); }
```

Điều kiện: field đó không có initializer. Khi đó phần prologue (code trước `super`) chạy từ con lên cha, rồi thân constructor chạy từ cha xuống con, nên method override được gọi từ constructor cha đã thấy giá trị đúng.
::::
