# EAGER trên collection items làm chậm mọi câu query đơn hàng

`fetch = FetchType.EAGER` nằm trong mapping nên áp cho mọi lần nạp `Order`, không chỉ endpoint này. `listForCustomer` chỉ cần id, trạng thái, tổng tiền và ngày, nhưng `findByCustomerIdOrderByCreatedAtDesc` là một query, và Hibernate nạp collection eager bằng một câu SELECT thêm cho mỗi đơn: khách có 200 đơn giờ tốn 201 query thay vì 1. Mọi màn hình khác chạm tới đơn hàng cũng trả giá y vậy, và không query nào chuyển EAGER về lazy được.

Sửa: giữ `items` là LAZY (mặc định của `@OneToMany`) và chỉ nạp ở chỗ cần: `@EntityGraph(attributePaths = "items")` trên method `findWithItemsById`, hoặc `join fetch` trong JPQL. DTO được dựng bên trong method `@Transactional` của service thì không còn `LazyInitializationException` nào phải né.
