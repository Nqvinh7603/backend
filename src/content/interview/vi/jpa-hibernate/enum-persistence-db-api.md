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

**Đừng lưu `EnumType.ORDINAL`** (số thứ tự của hằng). Lưu **một mã cố định** cho từng hằng qua `AttributeConverter`, và API cũng trả mã đó.

| Cách lưu | Chèn / đổi thứ tự hằng | Đổi tên hằng |
|---|---|---|
| `ORDINAL` | dữ liệu cũ **đổi nghĩa âm thầm** | an toàn |
| `STRING` | an toàn | cần `UPDATE` dữ liệu |
| mã `code` + converter | an toàn | an toàn |

**3 ý phải nói:**

1. Không dùng `ORDINAL`; lưu mã ổn định.
2. Thêm giá trị enum có thể làm vỡ client cũ.
3. Không bao giờ dùng lại mã cũ cho nghĩa mới.

## 1. Vì sao `ORDINAL` nguy hiểm?

Giống đánh số ghế theo thứ tự ngồi: chen một người vào đầu hàng là ai cũng bị đổi số. Chèn `PENDING` vào đầu enum thì số `0` cũ (vốn là `PAID`) giờ đọc ra `PENDING`, không có lỗi nào báo.

```java
public enum OrderStatus {
    PENDING("P"), PAID("A"), CANCELLED("C");
    private final String code;
    OrderStatus(String code) { this.code = code; }
    @JsonValue public String code() { return code; }
}
```

## 2. Sửa enum khi đã có dữ liệu thế nào?

| Thay đổi | Cách an toàn |
|---|---|
| Thêm giá trị | deploy code **đọc** được giá trị mới trước code **ghi** nó |
| Đổi tên hằng | lưu `code` thì không ảnh hưởng |
| Xoá giá trị | đánh dấu cũ → chuyển dữ liệu → xoá |

## 3. Thêm giá trị vào API có phá client không?

Có, nếu client đọc chặt: Jackson mặc định báo lỗi khi gặp giá trị lạ. Client nên có giá trị dự phòng `UNKNOWN` (`@JsonEnumDefaultValue`, phải bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`), server báo trước khi thêm.

## Câu hỏi nối tiếp

- **`EnumSet` lưu dạng bitmask được không?** Cũng phụ thuộc vị trí như `ORDINAL`; bảng nối hoặc mảng dễ bảo trì hơn.
- **`EnumMap` dùng ordinal có sao không?** Không, nó chỉ nằm trong bộ nhớ, không lưu ra ngoài.
- **Bẫy:** "Thêm giá trị enum luôn tương thích ngược." Client đọc chặt sẽ báo lỗi.
