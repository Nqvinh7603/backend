---
title: "Làm sao viết một class immutable? Record có immutable hoàn toàn không?"
level: mid
access: pro
order: 450
subtopic: classes-enums-records
tags: [immutability, record, design]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, equals-hashcode-contract, java-string-immutability-string-pool, java-record-vs-class]
quiz:
  question: "`record Order(List<String> items) {}`. Caller truyền một `ArrayList` vào rồi `add` thêm phần tử vào list đó. `order.items()` có đổi không?"
  options:
    - "Không: field của record là `final` nên immutable hoàn toàn"
    - "Không: compiler tự copy mọi collection khi tạo record"
    - "Lỗi biên dịch: record không nhận `List` mutable"
    - "Có: record chỉ immutable nông, cần `List.copyOf` khi tạo"
  answer: 3
  why: "Record chỉ làm field `final`; field vẫn trỏ tới đúng list caller đang giữ. Copy phòng thủ bằng `List.copyOf` trong compact constructor để immutable thật."
  wrong:
    - "`final` chỉ khoá tham chiếu của field; list mà nó trỏ tới vẫn sửa được."
    - "Canonical constructor sinh sẵn chỉ gán tham chiếu vào field, không copy gì."
    - "Component của record nhận kiểu nào cũng được; compiler không biết và không kiểm tra list có mutable hay không."
---

## Trả lời ngắn

Class immutable tạo xong là không đổi được nữa: field `private final`, class `final`, không setter, và copy những thứ sửa được như `List`.

```mermaid
flowchart TD
  A["Caller truyền List"] -->|"List.copyOf trong constructor"| B["Field private final"]
  A -->|"caller sửa list gốc"| E["Object không đổi"]
  B --> C["Getter trả list<br/>không sửa được"]
  B -->|"withItem"| D["Trả object mới"]
```

**3 ý phải nói:**

1. Muốn "sửa" thì trả object mới (`withX`).
2. Dùng chung giữa nhiều thread không cần khoá.
3. Record vẫn phải `List.copyOf` cho list bên trong.

## 1. Copy list trong constructor bằng `List.copyOf`

Code gọi `new Order("A1", items)`, rồi vài dòng sau `items.clear()` để dùng lại list. Nếu `Order` cất thẳng list nhận được thì đơn vừa tạo cũng rỗng theo. Field `final` không ngăn được, vì nó chỉ giữ cho biến trỏ mãi vào list đó.

```java
record Order(String id, List<String> items) {
    Order { items = List.copyOf(items); } // copy, không sửa được
}
```

Compact constructor này chép list trước khi gán vào field, nên từ đó `Order` không dính gì tới list của nơi gọi. Bỏ dòng ấy đi thì record chỉ immutable ở lớp ngoài (shallow). Xem thêm [Record khác class thế nào](https://steelreed.com/interview/java-core/java-record-vs-class/).

## 2. Viết class immutable không dùng record

Record lo sẵn ba dòng đầu, class thường thì tự làm cả năm:

- Mọi field `private final`.
- Không có setter.
- Class `final`, để lớp con không thêm chỗ sửa.
- Copy field sửa được, cả lúc nhận vào lẫn lúc trả ra.
- Method "sửa" trả về object mới.

## 3. `List.copyOf` khác `Collections.unmodifiableList` thế nào

`Collections.unmodifiableList(items)` chặn người cầm nó gọi `add`, nhưng bên dưới vẫn là list cũ. Ai giữ `items` thêm một phần tử thì nó cũng dài ra một phần tử. `List.copyOf` chép sang list riêng nên trong constructor hãy dùng nó. Nhớ là nó ném `NullPointerException` khi có phần tử `null`.

## Câu hỏi nối tiếp

- **Tạo object mới mỗi lần sửa có tốn không?** Object nhỏ thì GC dọn rất rẻ. Dữ liệu lớn đổi liên tục thì gom thay đổi bằng builder rồi tạo một lần.
- **`LocalDate` có cần copy không?** Không, các class trong `java.time` vốn đã immutable.
- **Bẫy:** `List.copyOf` chép danh sách, không chép từng phần tử. List chứa object có setter thì `order.items().get(0).setPrice(0)` vẫn sửa được đơn.
