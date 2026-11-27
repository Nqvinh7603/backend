---
title: "Thứ tự khởi tạo object trong Java ra sao? Vì sao không nên gọi method override được trong constructor?"
level: mid
access: free
order: 60
tags: [oop, constructor, initialization]
posts: [abstract-class-va-interface, template-method-va-composition, observer-pattern-va-spring-event]
related: [java-class-object-constructor, observer-pattern-pitfalls]
---

## Trả lời ngắn

Lần đầu `new Child()`: static của cha rồi static của con (chỉ một lần khi class được khởi tạo), sau đó với mỗi object: field/khối instance của cha → constructor cha → field/khối instance của con → constructor con. Vì constructor cha chạy trước khi field của con được gán, gọi một method mà con override từ constructor cha sẽ chạy code của con trên một object chưa khởi tạo xong: thấy `null`, `0`, thậm chí field `final` chưa có giá trị.

## Giải thích sâu

```java
class Parent {
    Parent() { init(); }              // nguy hiểm
    void init() {}
}
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.add("x"); } // NPE: items chưa được gán
}
```

Thứ tự đầy đủ:
1. Static field + static block của `Parent`, rồi của `Child` (theo thứ tự viết trong file).
2. Cấp phát object, mọi field nhận giá trị mặc định (`null`, `0`, `false`).
3. Constructor `Child` gọi `super(...)` → field initializer + instance block của `Parent` → thân constructor `Parent`.
4. Field initializer + instance block của `Child` → thân constructor `Child`.

### "This escape" — cùng một gốc vấn đề
Đăng ký `eventBus.subscribe(this)` hay khởi động thread dùng `this` trong constructor cũng để lộ object chưa xong ra ngoài. Thread khác có thể gọi listener trước khi field được gán, và đảm bảo hiển thị của field `final` (JMM) chỉ có khi constructor kết thúc mà `this` không bị lộ.

Cách sửa: constructor chỉ gán field; logic cần đa hình hoặc đăng ký đặt trong static factory (`create()` tạo xong rồi mới `subscribe`), method `init()` gọi tường minh, hoặc trong Spring dùng `@PostConstruct` / `SmartInitializingSingleton`. Nếu bắt buộc gọi từ constructor thì method phải `private` hoặc `final`. Từ Java 25 (JEP 513, flexible constructor bodies), lớp con còn có thể gán field của nó *trước* `super(...)`: `Child(String name) { this.name = name; super(); }`, với điều kiện field đó không có initializer. Khi đó phần prologue (code trước `super`) chạy từ con lên cha, rồi thân constructor chạy từ cha xuống con.

## Mẹo trả lời / Câu hỏi nối tiếp

- Effective Java: "Constructors must not invoke overridable methods" — nói được tên này là cộng điểm.
- Từ JDK 21, `javac -Xlint:this-escape` cảnh báo constructor gọi method có thể override (chỉ xét class mà lớp con ở package khác kế thừa được).
- Hay hỏi tiếp: static block chạy khi nào? Khi class được *initialize* (lần đầu dùng), không phải khi load.
- **Hiểu lầm thường gặp:** "field `final` luôn có giá trị khi đọc". Đọc trong lúc constructor cha đang chạy vẫn thấy giá trị mặc định.
