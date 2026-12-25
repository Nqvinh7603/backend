---
title: "Thứ tự khởi tạo object trong Java ra sao? Vì sao không nên gọi method override được trong constructor?"
level: mid
access: pro
order: 170
subtopic: oop-basics
tier: extended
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
  wrong:
    - "Thứ tự ngược lại: constructor cha chạy xong rồi field của con mới được gán."
    - "Java cho gọi method trong constructor, kể cả method override được; compiler không báo lỗi."
    - "Object đang tạo là `Child`, nên lời gọi vẫn dispatch tới `init()` đã override, dù đang ở trong constructor cha."
---

## Trả lời ngắn

Lần đầu dùng class: **static của cha rồi static của con** (một lần). Mỗi object mới: **field cha → constructor cha → field con → constructor con**.

```mermaid
flowchart TD
  A["Static cha"] --> B["Static con"]
  B -->|"mỗi object"| C["Instance cha:<br/>field, khối"]
  C --> D["Constructor cha"]
  D --> E["Instance con:<br/>field, khối"]
  E --> F["Constructor con"]
```

**3 ý phải nói:**

1. Static chạy một lần, cha trước con.
2. Constructor cha chạy khi field con chưa gán.
3. Không gọi method override được trong constructor.

## 1. Thứ tự đầy đủ là gì?

Giống xây nhà: móng (cha) xong mới tới tầng trên (con); lúc thợ làm móng, tầng trên chưa có gì.
1. Static của `Parent`, rồi của `Child`, chạy một lần.
2. Cấp phát object, mọi field nhận giá trị mặc định (`null`, `0`).
3. Field và constructor của `Parent`.
4. Field và constructor của `Child`.

## 2. Gọi method override trong constructor hỏng thế nào?

```java
class Parent { Parent() { init(); } void init() {} }
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.size(); }   // NPE: items chưa được gán
}
```

Lời gọi vẫn chạy bản của con, nhưng field của con còn `null`, kể cả field `final`.

## 3. Sửa thế nào?

- **Constructor chỉ gán field**.
- Logic cần đa hình: gọi sau khi tạo xong, qua static factory (`create()`), hoặc `@PostConstruct` trong Spring.
- Không để lộ `this` trong constructor (đăng ký listener, khởi động thread): thread khác có thể dùng object chưa xong.

## Câu hỏi nối tiếp

- **Compiler có cảnh báo không?** Từ JDK 21, `javac -Xlint:this-escape` cảnh báo trường hợp này.
- **Static block chạy khi nào?** Lần đầu class được dùng, không phải lúc load.
- **Bẫy:** "Field `final` luôn có giá trị khi đọc." Đọc lúc constructor cha đang chạy vẫn thấy giá trị mặc định.
