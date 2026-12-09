# `like '%...%'` không dùng được index

`lower(o.customerEmail) like '%nguyen%'` có wildcard ở đầu và bọc cột trong hàm, nên không B-tree nào giúp được. Kể cả khi đã có composite index đúng, Postgres vẫn đọc từng đơn của merchant theo thứ tự thời gian và so chuỗi cho tới khi đủ 20 dòng khớp. Tìm một email chỉ có 1 đơn trong 400.000 đơn của merchant là đọc cả 400.000 dòng, mỗi lần tìm như vậy. Merchant có email đầy đủ thì thường cần tìm chính xác chứ không cần "chứa".

Sửa: email đầy đủ thì so bằng trên cột đã chuẩn hoá (`customer_email_lower`), có index `(merchant_id, customer_email_lower)`. Cần tìm "chứa" thì dùng trigram: `pg_trgm` và index GIN `gin (lower(customer_email) gin_trgm_ops)`. Giới hạn tối thiểu 3 ký tự trong PR không làm truy vấn dùng được index.
