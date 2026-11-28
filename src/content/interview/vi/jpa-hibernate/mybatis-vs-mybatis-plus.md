---
title: "MyBatis khác MyBatis-Plus thế nào? Khi nào dùng cái nào?"
level: junior
access: free
order: 200
tags: [mybatis, mybatis-plus, orm]
posts: [orm-va-jpa]
related: [jpa-vs-hibernate-vs-jdbc-mybatis, mybatis-dynamic-sql-xml-vs-annotation, mybatis-resulttype-vs-resultmap]
---

## Trả lời ngắn

**MyBatis** là **SQL mapper**: bạn tự viết SQL (XML hoặc annotation), MyBatis lo bind tham số và map kết quả vào object. **MyBatis-Plus** là bộ mở rộng chạy **trên** MyBatis: kế thừa `BaseMapper<T>` là có sẵn CRUD một bảng, thêm `LambdaQueryWrapper` dựng điều kiện bằng code, plugin phân trang, xoá mềm `@TableLogic`. Hiệu năng như nhau vì bên dưới vẫn là MyBatis; hai cách **dùng chung được** trong một mapper.

## 1. Cùng việc CRUD, hai bên viết thế nào?

```java
// MyBatis: mỗi thao tác một câu SQL
@Select("SELECT * FROM users WHERE id = #{id}") User selectById(Long id);

// MyBatis-Plus: kế thừa là có insert, selectById, updateById, deleteById...
@Mapper interface UserMapper extends BaseMapper<User> {}
userMapper.selectList(new LambdaQueryWrapper<User>()
    .like(name != null, User::getName, name)       // điều kiện chỉ thêm khi name != null
    .eq(User::getStatus, Status.ACTIVE));
```

`User::getName` là method reference: đổi tên field thì IDE báo lỗi ngay, chuỗi trong XML thì không.

## 2. Hai bên khác nhau ở đâu?

| Tính năng | MyBatis | MyBatis-Plus |
|---|---|---|
| CRUD một bảng | Viết tay | Có sẵn qua `BaseMapper` |
| Điều kiện động | `<if>`, `<where>` trong XML | `LambdaQueryWrapper` |
| Phân trang | Tự viết `LIMIT` + `COUNT` | `PaginationInnerInterceptor` |
| Xoá mềm | Tự thêm `deleted = 0` | `@TableLogic` |
| Query nhiều bảng phức tạp | Mạnh nhất | Vẫn viết SQL tay |

## 3. Chọn thế nào?

- **Nhiều bảng CRUD đơn giản, cần làm nhanh**: MyBatis-Plus cho CRUD, SQL tay cho báo cáo.
- **Team mạnh SQL, truy vấn phức tạp là chính**: MyBatis thuần, mọi câu SQL đều đọc được trong một chỗ.
- **Domain nhiều quan hệ, cần dirty checking**: cân nhắc JPA thay vì cả hai.

## 4. MyBatis-Plus có bẫy gì?

- **`@TableLogic` chỉ áp cho câu do MP sinh**: SQL tay trong XML phải tự thêm `deleted = 0`.
- **Wrapper trong service** làm logic truy vấn rải khắp tầng nghiệp vụ, khó tìm, khó review; gom về mapper hoặc repository.
- **Update/delete với wrapper rỗng** thành câu áp cho **cả bảng**; bật `BlockAttackInnerInterceptor` để chặn.

## Tóm tắt

- MyBatis: SQL tay, map kết quả.
- MyBatis-Plus: CRUD sẵn, wrapper, phân trang, xoá mềm, chạy trên MyBatis.
- Dùng chung được: CRUD qua `BaseMapper`, SQL phức tạp viết tay.
- Cẩn thận xoá mềm trên SQL tay và update không điều kiện.

## Câu hỏi nối tiếp

- **MyBatis-Plus sinh id thế nào?** `@TableId(type = IdType.ASSIGN_ID)` sinh id kiểu Snowflake ở ứng dụng; `AUTO` dùng cột tự tăng.
- **Phân trang của MP chạy ra sao?** Interceptor viết lại câu SQL: thêm `LIMIT` theo dialect và chạy thêm câu `COUNT`.
- **So với JPA?** MyBatis không có persistence context, lazy loading ngầm hay dirty checking: ít "ma thuật", nhưng phải tự lo cập nhật.
- **Bẫy:** "MyBatis-Plus thay hẳn được SQL tay." Truy vấn nhiều bảng, aggregate phức tạp vẫn nên viết SQL.
