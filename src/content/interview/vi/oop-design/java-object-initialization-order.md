---
title: "Thứ tự khởi tạo object trong Java ra sao? Vì sao không nên gọi method override được trong constructor?"
level: mid
access: free
order: 160
subtopic: oop-basics
tags: [oop, constructor, initialization]
posts: [abstract-class-va-interface, template-method-va-composition, observer-pattern-va-spring-event]
related: [java-class-object-constructor, observer-pattern-pitfalls]
---

## Trả lời ngắn

Lần đầu `new Child()`: **static của cha rồi static của con** (một lần khi class được khởi tạo). Sau đó với mỗi object: **field/khối instance của cha → constructor cha → field/khối instance của con → constructor con**. Vì constructor cha chạy **trước khi field của con được gán**, gọi method mà con override từ constructor cha sẽ chạy code của con trên **object chưa khởi tạo xong**: thấy `null`, `0`, kể cả field `final` chưa có giá trị.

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

## Tóm tắt

- Static cha → static con (một lần); rồi instance cha → constructor cha → instance con → constructor con.
- Constructor cha chạy trước khi field con được gán.
- Không gọi method override được từ constructor.
- Không để lộ `this` trong constructor.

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
