---
title: "Làm sao viết một class bất biến? Record có bất biến hoàn toàn không?"
level: mid
access: free
order: 450
subtopic: classes-enums-records
tags: [immutability, record, design]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, equals-hashcode-contract, java-string-immutability-string-pool, java-record-vs-class]
quiz:
  question: "`record Order(List<String> items) {}`. Caller truyền một `ArrayList` vào rồi `add` thêm phần tử vào list đó. `order.items()` có đổi không?"
  options:
    - "Không: field của record là `final` nên bất biến hoàn toàn"
    - "Không: compiler tự copy mọi collection khi tạo record"
    - "Lỗi biên dịch: record không nhận `List` mutable"
    - "Có: record chỉ bất biến nông, cần `List.copyOf` khi tạo"
  answer: 3
  why: "Record chỉ làm field `final`; field vẫn trỏ tới đúng list caller đang giữ. Copy phòng thủ bằng `List.copyOf` trong compact constructor để bất biến thật."
---

## Trả lời ngắn

Class bất biến là class **tạo xong không đổi được**: field `private final`, không setter, class `final`, và **copy** những field có thể sửa như `List`.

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

## 1. Năm quy tắc là gì?

Giống tờ hoá đơn đã in: muốn đổi thì in tờ mới, không tẩy xoá tờ cũ.

- Mọi field `private final`.
- Không có setter.
- Class `final` để lớp con không phá.
- Copy field có thể sửa khi nhận vào và khi trả ra.
- Method "sửa" trả object mới.

## 2. Vì sao record vẫn cần copy?

`final` chỉ khoá biến, không khoá list mà biến trỏ tới. Caller còn giữ list gốc thì vẫn sửa được.

```java
record Order(String id, List<String> items) {
    Order { items = List.copyOf(items); } // copy, không sửa được
}
```

Record khác class thường ra sao: xem câu [Record khác class thế nào](/interview/java-core/java-record-vs-class/).

## 3. `List.copyOf` khác `unmodifiableList` ở đâu?

| | `List.copyOf` | `Collections.unmodifiableList` |
|---|---|---|
| Copy dữ liệu | Có | Không, chỉ là "cửa sổ nhìn" |
| List gốc đổi thì | Không ảnh hưởng | Đổi theo |

## Câu hỏi nối tiếp

- **Tạo object mới mỗi lần sửa có tốn không?** Object nhỏ thì GC dọn rất rẻ; dữ liệu lớn đổi liên tục thì dùng builder.
- **`LocalDate` có cần copy không?** Không, các class `java.time` vốn đã bất biến.
- **Bẫy:** "Mọi field `final` là bất biến." Field `final` trỏ tới list sửa được thì vẫn đổi được.
