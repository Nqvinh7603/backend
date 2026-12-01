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

Class bất biến cần **field `private final`, không setter, class `final`**, **copy phòng thủ** field mutable, method "sửa" trả **object mới**. **Record chỉ bất biến nông**: component là `List` mutable thì vẫn sửa được từ ngoài.

```mermaid
flowchart TD
  A["Caller truyền List"] -->|"List.copyOf trong constructor"| B["Field private final"]
  A -->|"caller sửa list gốc"| E["Object không đổi"]
  B --> C["Getter trả list<br/>không sửa được"]
  B -->|"withItem"| D["Trả object mới"]
```

**3 ý phải nói:**

1. Năm quy tắc: **field `private final`**, không setter, **class `final`**, **copy phòng thủ** khi nhận và trả, method "sửa" trả **object mới** (`withX`).
2. Đổi lại được **thread-safe miễn phí**, làm key `HashMap` an toàn, dễ cache.
3. **Record chỉ bất biến nông**: copy collection bằng **`List.copyOf`** trong compact constructor; `unmodifiableList` chỉ là view.

## 1. Năm quy tắc viết class bất biến?

- **`private final`** cho mọi field.
- **Không setter**.
- **Class `final`** (hoặc constructor private + factory) để lớp con không phá.
- **Copy phòng thủ** (defensive copy) field mutable khi nhận và khi trả.
- **Method "sửa" trả object mới** (`withX`).

## 2. Record có bất biến hoàn toàn không?

Không. Record sinh sẵn field final, constructor, `equals`/`hashCode`/`toString`, nhưng chỉ khoá tham chiếu.

```java
public record Order(String id, List<String> items, Instant createdAt) {
    public Order {                         // compact constructor
        Objects.requireNonNull(id);
        items = List.copyOf(items);        // copy + không sửa được
    }
    public Order withItem(String item) {
        var next = new ArrayList<>(items); next.add(item);
        return new Order(id, next, createdAt);
    }
}
```

Thiếu `List.copyOf`, caller vẫn giữ list gốc và `list.add(...)` sẽ đổi record. Record khác class thường ra sao, có làm entity được không, xem câu [Record khác class thế nào](/interview/java-core/java-record-vs-class/).

## 3. `List.copyOf` khác `unmodifiableList` ở đâu?

| Tiêu chí | `List.copyOf` | `Collections.unmodifiableList` |
|---|---|---|
| Copy dữ liệu | Có | Không, chỉ là view |
| List gốc đổi thì | Không ảnh hưởng | View đổi theo |
| Nhận `null` | Không | Có |

`java.time` (`Instant`, `LocalDate`) đã bất biến, không cần copy; `Date` cũ mutable, phải copy.

## Câu hỏi nối tiếp

- **Chia sẻ object bất biến giữa thread có cần `volatile`?** Không, nhờ đảm bảo của field `final` trong Java Memory Model (khi `this` không lộ ra trong constructor).
- **Tạo object mới mỗi lần sửa có tốn không?** Object nhỏ thì GC thế hệ trẻ dọn rất rẻ; cấu trúc lớn đổi liên tục thì dùng builder hoặc biến mutable cục bộ rồi đóng băng ở cuối.
- **Bẫy:** "Mọi field `final` là bất biến." Field `final` trỏ tới object mutable vẫn để lộ trạng thái đổi được.

::::deep[Jackson và record]
Jackson 2.12+ deserialize record trực tiếp qua canonical constructor, không cần setter hay constructor rỗng.
::::
