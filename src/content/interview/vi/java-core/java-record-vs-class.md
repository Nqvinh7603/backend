---
title: "Record là gì, khác class thường thế nào và có dùng làm JPA entity được không?"
level: junior
access: pro
order: 440
subtopic: classes-enums-records
tags: [record, java-17, jpa]
posts: [java-17-21-record-sealed-pattern-matching]
related: [sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
quiz:
  question: "Vì sao không nên dùng record làm JPA entity?"
  options:
    - "Record không tự sinh `equals`/`hashCode`, nên Hibernate so sai entity"
    - "Record không chứa được field kiểu `String` hay `List`"
    - "Record chỉ có từ Java 21, nên Hibernate 6 chưa hỗ trợ"
    - "Record `final`, immutable, thiếu no-arg constructor mà Hibernate cần"
  answer: 3
  why: "Record là class `final`, field `final`, không có no-arg constructor, trái với cách Hibernate tạo proxy và cập nhật trạng thái. Record vẫn rất hợp cho DTO và projection."
  wrong:
    - "Record tự sinh `equals`, `hashCode` và `toString` từ mọi component."
    - "Component của record nhận kiểu nào cũng được, kể cả `String` và `List`."
    - "Record chính thức từ Java 16, và Hibernate vẫn dùng record tốt cho DTO, projection."
---

## Trả lời ngắn

Record (từ Java 16) là class chuyên chở dữ liệu không đổi. Bạn khai các field một lần, compiler viết phần còn lại.

```mermaid
flowchart TD
  R["record Money(amount, currency)"] --> F["field private final"]
  R --> C["canonical constructor<br/>accessor amount()"]
  R --> Q["equals, hashCode, toString"]
  R -->|"dùng làm"| D["DTO, projection, value object"]
  R -.->|"không làm"| J["JPA entity"]
```

**3 ý phải nói:**

1. Tự sinh constructor, getter, `equals`, `hashCode`, `toString`.
2. Rất hợp làm DTO, không nên làm JPA entity.
3. Chỉ shallow immutable: list bên trong vẫn sửa được.

## 1. Record tự sinh constructor, getter, `equals`, `hashCode`

Viết tay `Money` bằng class thường thì phải gõ hai field, constructor, hai getter, `equals`, `hashCode`, `toString`. Thêm field thứ ba là sửa lại gần hết, và quên sửa `equals` thì không ai báo. Record gom tất cả vào dòng khai báo:

```java
record Money(BigDecimal amount, String currency) {
    Money {   // kiểm tra dữ liệu ngay khi tạo
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
    }
}
new Money(BigDecimal.TEN, "VND").amount(); // getter là amount(), không có get
```

Khối `Money { ... }` là compact constructor. Nó chạy trước khi gán field, nên không tạo được `Money` âm.

## 2. Khi nào dùng class thường thay vì record

Record không kế thừa class khác, và không có field nào ngoài những field ở dòng khai báo (trừ `static`). Cần một trong hai thứ đó, hoặc dữ liệu phải đổi theo thời gian, thì viết class. Request, response, kết quả query thì cứ dùng record. Nó vẫn implement interface và có method riêng được.

## 3. Vì sao record không làm JPA entity được

Hibernate tạo entity bằng constructor không tham số rồi mới đổ giá trị vào field. Khi cần lazy loading, nó sinh thêm lớp con làm proxy. Record không có sẵn constructor rỗng, field `final`, class cũng `final`, nên không đáp ứng được bước nào ở trên. Để entity là class thường, rồi trả dữ liệu ra ngoài bằng record.

## Câu hỏi nối tiếp

- **Làm sao cho list trong record không sửa được?** Gọi `List.copyOf` trong compact constructor.
- **Jackson đọc record được không?** Được, từ Jackson 2.12.
- **Record còn tiện ở đâu?** Trong `switch` từ Java 21: `case Money(var amount, var currency)` tách luôn hai field ra biến.
- **Bẫy:** `equals` của record gọi `equals` của từng field. `BigDecimal` coi `10` và `10.0` là khác nhau, nên hai `Money` cùng số tiền vẫn có thể không bằng nhau.
