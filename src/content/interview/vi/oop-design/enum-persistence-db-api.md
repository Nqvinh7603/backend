---
title: "Lưu enum xuống database và trả qua REST API thế nào để tiến hoá an toàn?"
level: senior
access: pro
order: 540
subtopic: clean-code
tags: [enum, database, api, jackson]
posts: [enum-trong-database-va-api]
related: [sealed-interface-vs-enum, layered-architecture-entity-dto, factory-method-vs-abstract-factory]
---

## Trả lời ngắn

**Không dùng `EnumType.ORDINAL`**: chèn hoặc đổi thứ tự hằng là dữ liệu cũ **đổi nghĩa âm thầm**. Dùng `EnumType.STRING`, hoặc tốt hơn là **một mã ổn định riêng** (`code`) tách khỏi tên hằng Java, ánh xạ bằng `AttributeConverter`. Trên API cũng vậy: serialize bằng mã ổn định (`@JsonValue`), và **coi việc thêm giá trị enum trong response là thay đổi có thể phá client**.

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

## Tóm tắt

- Không ORDINAL; ưu tiên mã ổn định + `AttributeConverter`.
- API serialize bằng mã; thêm giá trị có thể phá client.
- Deploy đọc trước, ghi sau; không tái dùng mã cũ.
- Bitmask có cùng rủi ro với ORDINAL.

## Câu hỏi nối tiếp

- **`EnumMap`/`EnumSet` dùng ordinal có sao không?** Không, chỉ trong bộ nhớ, không lưu ra ngoài.
- **Enum trạng thái có quy tắc chuyển?** Đặt method `canTransitionTo` trong enum.
- **Nguyên tắc chung cho API?** Postel's law: client chấp nhận rộng rãi, server gửi chặt chẽ.
- **Bẫy:** "Thêm giá trị enum là tương thích ngược." Với consumer deserialize chặt, nó làm vỡ client.
