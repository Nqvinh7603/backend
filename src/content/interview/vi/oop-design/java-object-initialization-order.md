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

Lần đầu dùng class, static của cha chạy rồi tới static của con, chỉ một lần. Mỗi object mới: field cha, constructor cha, field con, constructor con.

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

## 1. Bốn bước khi chạy `new Child()` lần đầu

Dòng `new Child()` đầu tiên trong chương trình kéo theo bốn bước:

1. Chạy phần static của `Parent`, rồi của `Child`.
2. Cấp phát object, mọi field nhận giá trị mặc định (`null`, `0`).
3. Gán field của `Parent`, chạy constructor của `Parent`.
4. Gán field của `Child`, chạy constructor của `Child`.

Những lần `new Child()` sau bắt đầu từ bước 2.

## 2. Constructor cha gọi method đã override gây `NullPointerException`

```java
class Parent { Parent() { init(); } void init() {} }
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.size(); }   // NPE: items chưa được gán
}
```

Object đang tạo là `Child`, nên `init()` gọi từ constructor của `Parent` vẫn chạy bản trong `Child`. Lúc này mới ở bước 3, còn `items` phải tới bước 4 mới được gán, dù là field `final`.

## 3. Gọi `init()` sau khi constructor chạy xong

Constructor chỉ nên gán field. Việc cần tới method của lớp con thì gọi khi object đã tạo xong, trong static factory như `create()`, hoặc trong `@PostConstruct` nếu là bean Spring. Không sửa được lớp cha thì từ Java 25, constructor con được gán `items` trước lời gọi `super()`, miễn là field đó chưa có giá trị ở chỗ khai báo.

Cũng đừng đưa `this` ra ngoài khi còn trong constructor, ví dụ đăng ký listener hay khởi động thread, vì thread khác có thể dùng object chưa tạo xong.

## Câu hỏi nối tiếp

- **Compiler có cảnh báo không?** Từ JDK 21, `javac -Xlint:this-escape` cảnh báo trường hợp này.
- **Static block chạy khi nào?** Lần đầu class được dùng, không phải lúc load.
- **Bẫy:** Field `final` vẫn đọc ra `null` nếu đọc lúc constructor cha đang chạy. Chỉ hằng như `final int MAX = 10` là luôn đúng, vì compiler chép sẵn giá trị vào chỗ dùng.
