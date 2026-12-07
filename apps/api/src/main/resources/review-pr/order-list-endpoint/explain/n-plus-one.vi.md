# N+1 query khi map từng đơn sang DTO

`findAll` chạy một câu SELECT lấy N đơn. `customer` là `@ManyToOne(fetch = LAZY)`, nên mỗi đơn giữ một proxy; gọi `getFullName()` làm Hibernate bắn thêm một SELECT vào bảng `customer`. `getItems().size()` khởi tạo collection lazy, thêm một SELECT vào `order_item` cho mỗi đơn.

Tổng cộng tới 1 + 2N câu (khách đã nạp thì Hibernate lấy lại trong persistence context): 500 đơn là gần 1.000 lượt đi DB. Local với 20 đơn không thấy chậm, production thì thấy. Đổi sang `EAGER` cũng không hết: `findAll` đi qua query (Criteria), không phải `find` theo id, nên Hibernate nạp association eager bằng câu SELECT riêng cho mỗi khách khác nhau.

Sửa: lấy đúng các cột cần trong một câu bằng DTO projection (`join` customer, `size(o.items)` thành subquery đếm), hoặc `join fetch` / `@EntityGraph` khi thật sự cần entity. Bật `spring.jpa.properties.hibernate.generate_statistics` hay đếm query trong test để bắt lại lỗi này.
