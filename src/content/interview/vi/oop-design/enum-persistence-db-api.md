---
title: "Lưu enum xuống database và trả qua REST API thế nào để tiến hoá an toàn?"
level: senior
access: pro
order: 380
tags: [enum, database, api, jackson]
posts: [enum-trong-database-va-api]
related: [sealed-interface-vs-enum, layered-architecture-entity-dto, factory-method-vs-abstract-factory]
---

## Trả lời ngắn

Không dùng `EnumType.ORDINAL`: chèn hoặc đổi thứ tự hằng là dữ liệu cũ đổi nghĩa âm thầm. Dùng `EnumType.STRING`, hoặc tốt hơn là một mã ổn định riêng (`code`) tách khỏi tên hằng Java, ánh xạ bằng `AttributeConverter`. Trên API cũng vậy: serialize bằng mã ổn định (`@JsonValue`), và coi việc thêm giá trị enum trong response là thay đổi có thể phá client — client phải xử lý giá trị lạ, server phải công bố trước.

## Giải thích sâu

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

### Tiến hoá khi đã có dữ liệu
- **Thêm** giá trị: an toàn với DB nếu dùng mã; deploy code đọc được giá trị mới *trước* code ghi nó (rolling deploy có cả bản cũ và mới).
- **Đổi tên** hằng Java: không ảnh hưởng nếu lưu `code`; nếu lưu `STRING` thì cần migration `UPDATE`.
- **Xoá**: đánh dấu deprecated, migrate dữ liệu, rồi mới xoá; không bao giờ tái dùng mã cũ cho nghĩa mới.
- Ràng buộc DB: `CHECK (status IN (...))` hoặc bảng tra cứu; native enum của PostgreSQL khó đổi hơn (thêm được, xoá thì không dễ).

### Thêm giá trị vào enum trong REST API có phải breaking change?
Với client deserialize chặt (Jackson mặc định ném lỗi với giá trị lạ, mobile app cũ có `switch` đầy đủ) thì **có**. Thiết kế: tài liệu hoá rằng enum có thể mở rộng; client bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE` với `@JsonEnumDefaultValue UNKNOWN`; server thông báo trước hoặc chỉ trả giá trị mới cho API version mới. Với request, server từ chối giá trị lạ bằng 400 rõ ràng.

### EnumSet lưu dạng bitmask
Gọn (`EnumSet` bên trong là một `long`), nhưng bit phụ thuộc vị trí → cùng vấn đề như ORDINAL: phải gán bit cố định tường minh cho từng hằng, không đọc được bằng mắt, khó query/index. Thường bảng nối hoặc mảng/JSON dễ bảo trì hơn.

## Mẹo trả lời / Câu hỏi nối tiếp

- `EnumMap`/`EnumSet` nhanh vì dùng mảng/bit theo ordinal trong bộ nhớ — an toàn vì không lưu ra ngoài.
- Đổi trạng thái hay có rule chuyển trạng thái: đặt method `canTransitionTo` trong enum.
- Senior: nhắc Postel's law — client chấp nhận rộng rãi, server gửi chặt chẽ.
- **Hiểu lầm thường gặp:** "Thêm giá trị enum là thay đổi tương thích ngược". Với consumer deserialize chặt, nó làm vỡ client.
