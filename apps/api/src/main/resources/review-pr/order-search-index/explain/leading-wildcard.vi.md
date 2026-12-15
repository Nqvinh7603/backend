# `like '%...%'` không dùng được index

`lower(o.customerEmail) like '%nguyen%'` có wildcard ở đầu và bọc cột trong hàm, nên không B-tree nào giúp được. Kể cả khi đã có composite index đúng, Postgres vẫn đọc từng đơn của merchant theo thứ tự thời gian và so chuỗi cho tới khi đủ 20 dòng khớp. Tìm một email chỉ có 1 đơn trong 400.000 đơn của merchant là đọc cả 400.000 dòng, và mỗi lần gõ phím lại đọc lại từ đầu. Khi đã có email đầy đủ, merchant thường cần tìm chính xác chứ không cần "chứa".

Sửa: email đầy đủ thì so bằng, `lower(customer_email) = ?`, dùng expression index `(merchant_id, lower(customer_email))`. Cần tìm "chứa" thì dùng trigram: `pg_trgm` và index GIN `gin (lower(customer_email) gin_trgm_ops)`. Giới hạn tối thiểu 3 ký tự trong PR không làm truy vấn dùng được index.
