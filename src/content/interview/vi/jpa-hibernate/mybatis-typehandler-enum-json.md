---
title: "TypeHandler trong MyBatis dùng để làm gì? Lưu enum và cột JSON thế nào?"
level: mid
access: pro
order: 670
subtopic: mybatis
tags: [mybatis, typehandler, enum, json]
posts: [mybatis-co-ban-spring-boot]
related: [enum-persistence-db-api, mybatis-resulttype-vs-resultmap]
quiz:
  question: "Enum `Status` lưu bằng `EnumOrdinalTypeHandler` (lưu 0, 1, 2). Team chèn `PENDING` vào đầu enum. Dữ liệu cũ sẽ ra sao?"
  options:
    - "Đọc sai: mọi số cũ giờ trỏ sang hằng khác"
    - "Không đổi gì: MyBatis lưu kèm tên enum"
    - "Lỗi lúc khởi động vì enum đổi thứ tự"
    - "MyBatis tự chạy migration đổi số cũ"
  answer: 0
  why: "Ordinal là vị trí trong enum. Chèn hằng mới lên đầu làm mọi vị trí dịch đi một, nên 0 cũ giờ đọc ra `PENDING`. Lưu tên (mặc định) hoặc một mã cố định thì an toàn."
  wrong:
    - "`EnumOrdinalTypeHandler` chỉ lưu con số. Lưu tên là việc của `EnumTypeHandler` mặc định."
    - "MyBatis không kiểm thứ tự enum so với dữ liệu lúc khởi động; app chạy bình thường và đọc sai trong im lặng."
    - "MyBatis chỉ map dữ liệu, không có cơ chế migration; muốn đổi số cũ phải tự viết migration."
---

## Trả lời ngắn

**TypeHandler** là bộ chuyển đổi giữa kiểu Java và kiểu cột DB. MyBatis có sẵn cho kiểu thường; enum mã riêng, JSON, mảng thì tự viết.

```mermaid
flowchart TD
  J["Field Java: Status.ACTIVE"] -->|"ghi: setParameter"| H["TypeHandler"]
  H --> D["Cột DB: 'A'"]
  D -->|"đọc: getResult"| H2["TypeHandler"]
  H2 --> J2["Field Java: Status.ACTIVE"]
```

**3 ý phải nói:**

1. Mặc định enum lưu bằng tên (`EnumTypeHandler`).
2. Không lưu ordinal: thêm hằng là hỏng dữ liệu cũ.
3. JSON cần handler riêng dùng Jackson.

## 1. Enum nên lưu thế nào?

Giống mã sân bay: "SGN" không đổi dù danh sách sân bay đổi thứ tự.

| Cách | Lưu | Rủi ro |
| --- | --- | --- |
| `EnumTypeHandler` (mặc định) | `"ACTIVE"` | đổi tên hằng là hỏng |
| `EnumOrdinalTypeHandler` | `0` | chèn hoặc đổi thứ tự là hỏng |
| Handler tự viết | mã cố định `"A"` | an toàn nhất |

## 2. Viết handler cho cột JSON thế nào?

Kế thừa `BaseTypeHandler<T>`, ghi bằng `writeValueAsString`, đọc bằng `readValue`:

```java
public void setNonNullParameter(PreparedStatement ps, int i, Address a, JdbcType t) throws SQLException {
  ps.setString(i, toJson(a));                    // {"city":"HN"}
}
public Address getNullableResult(ResultSet rs, String col) throws SQLException {
  return fromJson(rs.getString(col));            // Address[city=HN]
}
```

PostgreSQL `jsonb` cần `ps.setObject(i, json, Types.OTHER)`.

## 3. Đăng ký handler ở đâu?

- Toàn app: `mybatis.type-handlers-package: com.shop.handler`.
- Một cột: `#{address, typeHandler=com.shop.AddressHandler}` hoặc trong `<result>` của `resultMap`.

## Câu hỏi nối tiếp

- **Handler có lo `null` không?** `BaseTypeHandler` lo `null`; bạn chỉ viết phần khác `null`.
- **Exception của Jackson?** Bọc vào `SQLException` để lỗi hiện rõ cột nào.
- **Bẫy:** "Ordinal tiết kiệm chỗ nên tốt hơn." Tiết kiệm vài byte, đổi lấy dữ liệu đọc sai.
