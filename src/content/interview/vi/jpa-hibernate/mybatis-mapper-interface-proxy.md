---
title: "Mapper interface trong MyBatis không có class implement, vậy ai chạy SQL? namespace và id ghép với nhau thế nào?"
level: junior
access: pro
order: 610
subtopic: mybatis
tags: [mybatis, mapper, proxy, spring-boot]
posts: [mybatis-co-ban-spring-boot]
related: [mybatis-dynamic-sql-xml-vs-annotation, mybatis-resulttype-vs-resultmap, jpa-vs-hibernate-vs-jdbc-mybatis]
quiz:
  question: "Gọi `userMapper.findById(7)` thì nhận lỗi `Invalid bound statement (not found)`. Nguyên nhân hay gặp nhất là gì?"
  options:
    - "Bảng `users` chưa có dòng nào có id bằng 7"
    - "Thiếu class `UserMapperImpl` implement interface"
    - "`namespace` hoặc `id` trong XML không khớp interface và method"
    - "Connection pool đã hết kết nối rảnh"
  answer: 2
  why: "MyBatis tìm câu SQL theo khoá `namespace.id`. Sai một chữ, hoặc file XML nằm ngoài `mapper-locations`, là không tìm thấy. Không cần class implement: proxy làm thay."
  wrong:
    - "Không có dòng nào thì method chỉ trả `null`. Lỗi này xảy ra trước khi câu SQL kịp chạy."
    - "Mapper không cần class implement: MyBatis tạo proxy cho interface lúc chạy."
    - "Hết connection thì lỗi là timeout khi lấy connection từ pool. Lỗi này nói MyBatis không tìm thấy câu SQL."
---

## Trả lời ngắn

MyBatis tạo một **proxy** (object đóng thế) cho interface. Gọi method thì proxy tìm câu SQL theo khoá **`namespace` + `id`**, rồi chạy nó.

```mermaid
flowchart TD
  C["userMapper.findById(7)"] --> P["Proxy do MyBatis tạo"]
  P --> K["Khoá: com.shop.UserMapper.findById"]
  K --> X["Câu SQL trong UserMapper.xml"]
  X --> D["SqlSession chạy, trả User"]
```

**3 ý phải nói:**

1. Không cần class implement; proxy làm thay.
2. `namespace` là tên đầy đủ của interface, `id` là tên method.
3. Spring Boot tìm mapper qua `@Mapper` hoặc `@MapperScan`.

## 1. Proxy làm gì khi bạn gọi method?

Giống tổng đài: bạn gọi tên phòng, tổng đài tra danh bạ rồi nối máy. Proxy tra câu SQL theo tên interface và method.

```xml
<mapper namespace="com.shop.UserMapper">         <!-- tên đầy đủ của interface -->
  <select id="findById" resultType="User">        <!-- id = tên method -->
    SELECT id, user_name FROM users WHERE id = #{id}
  </select>
</mapper>
```

## 2. Spring Boot nối mapper vào app thế nào?

- **Starter**: `mybatis-spring-boot-starter` tạo `SqlSessionFactory` từ `DataSource`.
- **Quét mapper**: interface có `@Mapper`, hoặc `@MapperScan("com.shop.mapper")` cho cả package.
- **Tìm XML**: `mybatis.mapper-locations: classpath:mapper/*.xml`.
- **Inject**: mapper là bean, dùng như mọi bean khác.

## 3. Lỗi `Invalid bound statement (not found)` sửa thế nào?

Kiểm theo thứ tự:

1. `namespace` khớp tên đầy đủ của interface.
2. `id` khớp tên method, kể cả hoa thường.
3. File XML nằm trong `mapper-locations` và có trong file jar.

## Câu hỏi nối tiếp

- **Hai method trùng tên (overload) được không?** Không nên. Khoá chỉ có tên method, nên đặt tên khác nhau.
- **Một method có cả `@Select` và XML?** MyBatis báo lỗi trùng khoá lúc khởi động.
- **Bẫy:** "Mapper giữ connection suốt đời app." Mỗi lần gọi mượn connection qua `SqlSessionTemplate` rồi trả lại pool.
