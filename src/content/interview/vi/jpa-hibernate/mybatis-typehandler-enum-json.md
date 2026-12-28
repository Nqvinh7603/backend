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

TypeHandler đổi qua lại giữa kiểu Java và kiểu cột DB. MyBatis có sẵn cho kiểu thường và enum; enum dùng mã riêng, JSON hay mảng thì tự viết.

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

## 1. Thêm `PENDING` lên đầu enum, đơn cũ đổi trạng thái

`EnumOrdinalTypeHandler` lưu vị trí của hằng, `ACTIVE` đứng đầu thì thành số 0. Có người chèn `PENDING` lên trước, và từ bản deploy đó mọi số 0 cũ đọc ra `PENDING`. App không báo lỗi gì.

`EnumTypeHandler` mặc định lưu chữ `"ACTIVE"` nên đổi thứ tự thoải mái, chỉ hỏng khi đổi tên hằng. Với đa số bảng, để mặc định là đủ. Khi DB dùng chung với hệ thống khác hoặc tên hằng hay đổi, viết handler lưu mã cố định như `"A"`.

## 2. Cột `address` chứa JSON

Kế thừa `BaseTypeHandler<Address>`. Lúc ghi thì đổi object thành chuỗi, lúc đọc thì làm ngược lại:

```java
public void setNonNullParameter(PreparedStatement ps, int i, Address a, JdbcType t) throws SQLException {
  ps.setString(i, toJson(a));                    // {"city":"HN"}
}
public Address getNullableResult(ResultSet rs, String col) throws SQLException {
  return fromJson(rs.getString(col));            // Address[city=HN]
}
```

`toJson` và `fromJson` gọi `writeValueAsString` và `readValue` của Jackson. Còn hai bản `getNullableResult` nữa, đọc theo số thứ tự cột và từ `CallableStatement`, viết tương tự.

Cột `jsonb` của PostgreSQL không nhận `setString`, phải dùng `ps.setObject(i, json, Types.OTHER)`.

## 3. Cho MyBatis biết handler ở đâu

Khai `mybatis.type-handlers-package: com.shop.handler` thì mọi field kiểu `Address` trong app đều dùng nó. Chỉ một cột cần thì ghi tại chỗ: `#{address, typeHandler=com.shop.AddressHandler}` khi ghi, và `typeHandler` trên `<result>` của `resultMap` khi đọc.

## Câu hỏi nối tiếp

- **Handler có lo `null` không?** `BaseTypeHandler` lo `null`; bạn chỉ viết phần khác `null`.
- **Exception của Jackson?** Jackson 3 (Spring Boot 4) ném unchecked, `BaseTypeHandler` tự báo kèm tên cột. Jackson 2 ném checked, phải bọc vào `SQLException`.
- **Bẫy:** Chọn ordinal để tiết kiệm vài byte mỗi dòng. Khi thứ tự enum đổi, dữ liệu sai mà không có log nào báo.
