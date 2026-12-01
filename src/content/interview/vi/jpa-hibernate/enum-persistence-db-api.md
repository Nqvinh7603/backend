---
title: "Lưu enum xuống database và trả qua REST API thế nào để tiến hoá an toàn?"
level: mid
access: pro
order: 140
subtopic: setup-mapping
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
---

## Trả lời ngắn

**Đừng lưu `EnumType.ORDINAL`**: lưu **một mã ổn định** (`code`) tách khỏi tên hằng, ánh xạ bằng `AttributeConverter`, và trả mã đó qua API bằng `@JsonValue`. Coi việc **thêm giá trị enum** trong response là thay đổi có thể phá client.

| Cách lưu | Chèn / đổi thứ tự hằng | Đổi tên hằng Java |
|---|---|---|
| `ORDINAL` | dữ liệu cũ **đổi nghĩa âm thầm** | an toàn |
| `STRING` | an toàn | cần migration `UPDATE` |
| mã `code` + `AttributeConverter` | an toàn | an toàn |

**3 ý phải nói:**

1. **Không `ORDINAL`**; ưu tiên **mã ổn định** + `AttributeConverter`, bitmask `EnumSet` có cùng rủi ro với ordinal.
2. API serialize bằng mã (`@JsonValue`); **thêm giá trị** có thể làm vỡ client deserialize chặt.
3. Deploy code **đọc** giá trị mới **trước** code **ghi** nó; **không bao giờ tái dùng mã cũ** cho nghĩa mới.

## 1. Mã ổn định trông thế nào?

```java
public enum OrderStatus {
    PENDING("P"), PAID("A"), CANCELLED("C");
    private final String code;
    OrderStatus(String code) { this.code = code; }
    @JsonValue public String code() { return code; }
    @JsonCreator public static OrderStatus of(String c) {
        return Arrays.stream(values()).filter(s -> s.code.equals(c)).findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Unknown status " + c));
    }
}
@Converter(autoApply = true)
class OrderStatusConverter implements AttributeConverter<OrderStatus, String> { ... }
```

## 2. Tiến hoá enum khi đã có dữ liệu?

| Thay đổi | Cách làm an toàn |
|---|---|
| Thêm giá trị | an toàn với DB nếu dùng mã; deploy code **đọc** được giá trị mới **trước** code **ghi** nó (rolling deploy có cả bản cũ lẫn mới) |
| Đổi tên hằng Java | không ảnh hưởng nếu lưu `code`; lưu `STRING` thì cần migration `UPDATE` |
| Xoá | deprecated → migrate dữ liệu → xoá; **không bao giờ tái dùng mã cũ** cho nghĩa mới |

Ràng buộc DB: `CHECK (status IN (...))` hoặc bảng tra cứu. Native enum của PostgreSQL khó đổi hơn: thêm được, xoá thì không dễ.

## 3. Thêm giá trị enum vào REST API có phải breaking change?

Với client deserialize chặt thì **có**: Jackson mặc định ném lỗi với giá trị lạ, mobile app cũ có `switch` đầy đủ.

- **Tài liệu hoá** rằng enum có thể mở rộng.
- **Client** bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE` với `@JsonEnumDefaultValue UNKNOWN`.
- **Server** thông báo trước, hoặc chỉ trả giá trị mới cho API version mới.
- **Request** có giá trị lạ: server trả 400 rõ ràng.

## 4. Lưu `EnumSet` dạng bitmask được không?

Gọn (`EnumSet` bên trong là một `long`), nhưng **bit phụ thuộc vị trí**: cùng vấn đề như ORDINAL.
- Phải gán bit cố định tường minh cho từng hằng.
- Không đọc được bằng mắt, khó query/index.
- Thường **bảng nối hoặc mảng/JSON** dễ bảo trì hơn.

## Câu hỏi nối tiếp

- **`EnumMap`/`EnumSet` dùng ordinal có sao không?** Không, chỉ trong bộ nhớ, không lưu ra ngoài.
- **Enum trạng thái có quy tắc chuyển?** Đặt method `canTransitionTo` trong enum.
- **Nguyên tắc chung cho API?** Postel's law: client chấp nhận rộng rãi, server gửi chặt chẽ.
- **Bẫy:** "Thêm giá trị enum là tương thích ngược." Với consumer deserialize chặt, nó làm vỡ client.
