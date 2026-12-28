---
title: "Lưu enum xuống database và trả qua REST API thế nào để tiến hoá an toàn?"
level: mid
access: pro
order: 140
subtopic: setup-mapping
tier: extended
tags: [enum, database, api, jackson]
posts: [enum-trong-database-va-api]
related: [sealed-interface-vs-enum, layered-architecture-entity-dto, factory-method-vs-abstract-factory]
quiz:
  question: "Cột `status` lưu bằng `EnumType.ORDINAL`. Một dev chèn `PENDING` vào đầu enum `OrderStatus`. Dữ liệu cũ thế nào?"
  options:
    - "Đổi nghĩa âm thầm: số cũ giờ trỏ sang hằng khác"
    - "Hibernate báo lỗi khi đọc vì ordinal không khớp"
    - "Không sao, Hibernate lưu kèm tên hằng để đối chiếu"
    - "Chỉ dòng mới bị ảnh hưởng, dòng cũ giữ nguyên nghĩa"
  answer: 0
  why: "`ORDINAL` lưu vị trí của hằng; chèn hằng mới làm mọi vị trí phía sau dịch đi mà không có lỗi nào. Lưu mã ổn định qua `AttributeConverter` thì không phụ thuộc thứ tự."
  wrong:
    - "Số cũ vẫn là một ordinal hợp lệ của enum mới, nên Hibernate đọc ra bình thường, chỉ là ra hằng khác."
    - "`ORDINAL` chỉ lưu đúng một con số trong cột, không có tên hằng nào đi kèm để đối chiếu."
    - "Dòng cũ mới là dòng bị hại: số trong DB giữ nguyên, còn hằng ứng với số đó đã dịch đi một vị trí."
---

## Trả lời ngắn

Lưu một mã cố định cho từng hằng qua `AttributeConverter`, và API cũng trả mã đó. Đừng lưu số thứ tự (`EnumType.ORDINAL`).

| Cách lưu | Chèn / đổi thứ tự hằng | Đổi tên hằng |
|---|---|---|
| `ORDINAL` | dữ liệu cũ **đổi nghĩa âm thầm** | an toàn |
| `STRING` | an toàn | cần `UPDATE` dữ liệu |
| mã `code` + converter | an toàn | an toàn |

**3 ý phải nói:**

1. Không dùng `ORDINAL`; lưu mã ổn định.
2. Thêm giá trị có thể làm lỗi client cũ.
3. Không dùng lại mã cũ cho nghĩa mới.

## 1. Chèn `PENDING` vào đầu enum làm đơn `PAID` đổi nghĩa

Ban đầu `PAID` đứng đầu enum nên cột `status` lưu số `0`. Thêm `PENDING` lên trước, số `0` trong DB vẫn nguyên nhưng Hibernate đọc ra `PENDING`: đơn đã trả tiền thành đơn đang chờ mà không có lỗi nào.

Mỗi hằng có mã riêng thì thứ tự khai báo không còn ảnh hưởng:

```java
public enum OrderStatus {
    PENDING("P"), PAID("A"), CANCELLED("C");
    private final String code;
    OrderStatus(String code) { this.code = code; }
    @JsonValue public String code() { return code; }
}
```

`AttributeConverter` ghi `code` xuống cột và đổi ngược khi đọc. `@JsonValue` làm JSON cũng trả `"A"`.

## 2. Thêm hằng thì deploy code đọc trước code ghi

Khi rolling deploy, bản cũ và mới chạy song song. Bản mới ghi mã `"R"` thì bản cũ chưa biết mã này sẽ lỗi khi đọc. Deploy bản biết đọc `"R"` lên mọi instance trước, rồi mới bật phần ghi.

Xoá hằng thì ngừng ghi, chuyển dữ liệu cũ sang mã khác, rồi xoá khỏi code.

## 3. Jackson báo lỗi khi client gặp giá trị enum lạ

Client Java đọc JSON có mã mới sẽ lỗi khi deserialize. Client nên có hằng `UNKNOWN` gắn `@JsonEnumDefaultValue` và bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`. Server nên báo trước khi thêm.

## Câu hỏi nối tiếp

- **`EnumSet` lưu dạng bitmask được không?** Nó cũng phụ thuộc vị trí như `ORDINAL`. Nên dùng bảng nối hoặc cột mảng.
- **`EnumMap` dùng ordinal có sao không?** Không, vì nó chỉ nằm trong bộ nhớ.
- **Bẫy:** Coi thêm giá trị enum là thay đổi vô hại. Server vẫn chạy, còn app cũ của khách lỗi ngay khi gặp mã mới.
