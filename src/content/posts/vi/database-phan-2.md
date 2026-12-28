---
title: "Database: chuẩn hoá dữ liệu 1NF–5NF và phi chuẩn hoá"
description: "Lan đổi số điện thoại, 37 đơn được cập nhật còn 83 đơn vẫn giữ số cũ. Từ đó đi tới cách tách bảng để mỗi thứ chỉ lưu một chỗ, tên gọi 1NF tới BCNF, và hai trường hợp lưu lặp lại là đúng."
date: 2026-11-17
area: database
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [normalization, functional-dependency, normal-forms, bcnf, denormalization]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · **3. Chuẩn hoá** · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

:::summary
Số điện thoại của khách nên nằm ở đúng một dòng, vì chép ra nhiều nơi thì sớm muộn cũng có nơi quên sửa. Cách tìm chỗ tách là hỏi từng cột: biết cái gì thì suy ra được nó. Tách tới 3NF rồi dừng, và chỉ lưu lặp khi đó là giá trị tại một thời điểm, hoặc khi đã đo thấy chậm và có cách đối chiếu.
:::

::::sheet
### Normalization và ba loại anomaly
**Normalization** là tách bảng để mỗi thông tin chỉ lưu ở một chỗ. Bảng gộp mọi thứ gây ra ba loại **anomaly** (dữ liệu sai khi sửa, thêm, xoá).

| Anomaly | Ví dụ bảng đơn hàng gộp |
| --- | --- |
| Update | Đổi số điện thoại phải sửa 3 dòng |
| Insert | Không thêm được sản phẩm chưa ai mua |
| Delete | Xoá đơn 1 thì mất luôn tên sản phẩm P2 |

### Các dạng chuẩn từ 1NF tới 5NF
2NF, 3NF và BCNF là quy tắc về **phụ thuộc hàm** `A → B` (biết A thì xác định được đúng một B). Bảng đạt dạng sau cũng đạt các dạng trước.

```mermaid
flowchart TD
  A["1NF: mỗi ô một giá trị"] --> B["2NF: phụ thuộc cả khoá ghép"]
  B --> C["3NF: không bắc cầu PK → X → Y"]
  C --> D["BCNF: vế trái luôn là superkey"]
  D --> E["4NF: không gộp hai tập độc lập"]
  E --> F["5NF: chỉ tách khi có quy tắc vòng"]
```

### Ví dụ vi phạm 2NF và 3NF
Cột không khoá phải phụ thuộc vào khoá, toàn bộ khoá và chỉ khoá. Cột nào vi phạm thì chuyển sang bảng riêng.

- 2NF: `product_name` chỉ phụ thuộc `product_id` nên chuyển sang bảng `product`.
- 3NF: `emp_id → zip → city` là bắc cầu nên tách bảng `zip_code`.
- Giá lúc mua trong `order_item` là giá trị lịch sử nên không vi phạm.

### Khi nào tách bảng theo 4NF và 5NF
4NF và 5NF phụ thuộc quy tắc nghiệp vụ, chỉ nhìn dữ liệu thì không biết được. Trước khi tách, hãy hỏi xem các cột có ràng buộc nhau không.

| Bảng | Khi nào tách |
| --- | --- |
| `(emp, skill, language)` | Khi kỹ năng và ngôn ngữ độc lập (4NF) |
| `(agent, company, product)` | Chỉ khi có quy tắc vòng (5NF) |

### Khi nào nên denormalize
Bảng đã chuẩn hoá thì ghi dễ đúng, đổi lại khi đọc phải join. Hãy chuẩn hoá trước, chỉ **denormalize** khi đã đo thấy chậm.

- Đo xem query nào chậm, chậm bao nhiêu, ở mức tải nào.
- Mỗi bản sao cần một nguồn dữ liệu gốc và cách đồng bộ.
- Ghi lý do vào migration hoặc ADR.

### Ghi nhớ
- 2NF chỉ cần xét khi bảng có khoá ghép.
- Bảng đạt 3NF vẫn có thể chưa đạt BCNF.
- Cột JSON phù hợp khi luôn đọc và ghi cả khối.
- Để database tự cộng `comment_count` trong câu `UPDATE`.
### Điểm phỏng vấn
- 2NF khác 3NF thế nào? → 2NF cấm phụ thuộc một phần khoá, 3NF cấm phụ thuộc bắc cầu.
- Khi nào denormalize? → Khi đã đo thấy chậm và có cách đồng bộ bản sao.
- Giá lúc mua có phải dữ liệu trùng? → Không, đó là giá trị lịch sử cần lưu.
### Lỗi thường gặp
- Coi dữ liệu lặp giữa các dòng là lỗi 1NF, thật ra là lỗi 2NF hoặc 3NF.
- Tách bảng ba cột theo 5NF khi không có quy tắc vòng.
- Lưu `phone1`, `phone2`, `phone3` thay vì bảng con.
::::

Lan mua ở shop 120 đơn rồi đổi số điện thoại. Bảng `orders` chép số của khách vào từng đơn, nên có 120 chỗ phải sửa. Job cập nhật chỉ sửa đơn trong 30 ngày gần nhất, được 37 dòng. Tháng sau Lan đổi trả một đơn cũ, shipper gọi vào số đã bỏ. Trong log không có lỗi nào, vì với database thì số cũ và số mới đều hợp lệ.

Sửa cái job thì lần này xong, lần sau lại có chỗ khác quên. Cách chắc hơn là chỉ giữ số điện thoại ở một dòng duy nhất. Tách bảng để mỗi sự thật nằm đúng một chỗ gọi là chuẩn hoá (normalization).

## Tìm phụ thuộc hàm để biết cách tách bảng

Lấy một bảng gộp hay gặp, `order_line(order_id, product_id, customer_phone, product_name, qty)`. Mỗi dòng là một sản phẩm trong một đơn, nên khoá, tức nhóm cột chỉ ra đúng một dòng, là cặp `(order_id, product_id)`.

Với từng cột, hãy hỏi cần biết gì để suy ra nó. Số lượng `qty` thì phải biết cả đơn lẫn sản phẩm. Tên sản phẩm chỉ cần `product_id`. Số điện thoại chỉ cần `order_id`, vì biết đơn là biết khách. Quan hệ "biết A thì ra đúng một B" có tên là phụ thuộc hàm (functional dependency), viết là `A → B`.

Hai cột sau suy ra được từ một nửa của khoá, nên chúng bị chép lại ở mọi dòng có nửa đó. Bảng gộp còn gây lỗi cả lúc thêm và xoá. Sản phẩm mới nhập về chưa ai mua thì không có đơn nào để ghi tên nó vào. Xoá đơn duy nhất có con chuột thì mất luôn tên con chuột. Lỗi dữ liệu khi sửa, thêm và xoá như vậy gọi là anomaly.

Vế trái của mỗi mũi tên thành khoá của một bảng:

```sql
CREATE TABLE customer (               -- customer_id → name, phone; product tương tự
  id    BIGINT PRIMARY KEY,
  name  VARCHAR(100) NOT NULL,
  phone VARCHAR(15)  NOT NULL
);
CREATE TABLE orders (                 -- order_id → customer_id
  id          BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL
);
CREATE TABLE order_item (             -- (order_id, product_id) → qty, unit_price
  order_id   BIGINT      NOT NULL,
  product_id VARCHAR(10) NOT NULL,
  qty        INT         NOT NULL CHECK (qty > 0),
  unit_price DECIMAL(12,0) NOT NULL,   -- ảnh chụp giá lúc mua, không phải bản trùng
  PRIMARY KEY (order_id, product_id)
);
```

Lan đổi số thì sửa một dòng trong `customer`, đơn cũ đơn mới đều đọc từ đó.

```mermaid
flowchart LR
  A["SĐT của Lan<br/>chép ở 120 dòng đơn"] --> B["đổi số<br/>job sửa 37 dòng"]
  B --> C["83 dòng còn số cũ"]
  D["chuẩn hoá<br/>1 dòng customer"] --> E["đổi 1 dòng<br/>không thể lệch"]
```

AI liệt kê các mũi tên này khá nhanh. Còn "mỗi khách chỉ có một số điện thoại" có đúng với shop của bạn không thì phải hỏi người bán hàng.

## Các dạng chuẩn 1NF, 2NF, 3NF và BCNF

Khi phỏng vấn bạn sẽ được hỏi về 1NF, 2NF, 3NF. Mỗi dạng chuẩn cấm một kiểu lỗi, xếp từ dễ thấy tới khó thấy.

1NF đòi mỗi ô chỉ chứa một giá trị. Nhét ba số điện thoại vào một ô, hoặc thêm cột `phone1`, `phone2`, thì nên chuyển sang bảng con. 2NF cấm cột chỉ phụ thuộc vào một phần của khoá ghép, như `product_name` ở trên. 3NF cấm phụ thuộc bắc cầu (transitive dependency), tức là cột suy ra được qua một cột khác không phải khoá. Từ đơn ra khách, từ khách ra số điện thoại, vậy số điện thoại phải nằm ở bảng khách. Câu tiếng Anh hay dùng để nhớ là "the key, the whole key, and nothing but the key".

BCNF chặt hơn 3NF một chút, các dạng 4 và 5 thì hiếm khi cần tới. Với hệ thống ghi nhiều như bán hàng, mình dừng ở 3NF hoặc BCNF.

::::deep[BCNF, 4NF và 5NF trong ba ví dụ]
BCNF đòi vế trái của mọi mũi tên phải là khoá. Trường có quy tắc mỗi sinh viên học một môn với một giáo viên, và mỗi giáo viên chỉ dạy một môn. Bảng `(student, subject, teacher)` đạt 3NF, nhưng `teacher → subject` có vế trái không phải khoá, nên tên môn bị chép lại theo từng sinh viên. Tách ra thì hết lặp, đổi lại database không còn tự giữ được quy tắc "mỗi sinh viên một giáo viên mỗi môn", bạn phải kiểm trong code.

4NF nói về hai danh sách không liên quan nằm chung bảng, như `(student, course, hobby)`. Ba khoá học và bốn sở thích thành 12 dòng. Tách thành hai bảng.

5NF là tách ba cột thành ba bảng hai cột. Chỉ làm khi nghiệp vụ xác nhận có quy tắc ràng buộc vòng giữa ba cột, không thì lúc nối lại sẽ ra những dòng chưa từng có.
::::

## Lưu giá lúc mua trong order_item (unit_price)

Bảng `product` đã có giá, mà `order_item` lại có thêm `unit_price`. Nhiều người mới học thấy lặp nên bỏ cột này. Nếu bỏ, hôm nay tăng giá thì doanh thu tháng trước cũng tăng theo.

Giá đang bán và giá hôm khách mua là hai điều khác nhau, chỉ tình cờ bằng nhau lúc đặt hàng. Khi phân vân, hãy hỏi khi bản gốc đổi thì bản này có phải đổi theo không. Số điện thoại thì có. Giá đã mua, địa chỉ đã giao thì không, và những cột như vậy cứ giữ lại.

## Denormalize với cột đếm comment_count

Tách bảng làm ghi dễ đúng, còn đọc thì phải nối nhiều bảng. Có lúc đọc quá chậm, ví dụ trang chủ phải đếm bình luận của từng bài viết, người ta thêm hẳn cột `post.comment_count`. Cố ý lưu lặp như vậy gọi là denormalize.

Hãy đo trước, câu nào chậm và chậm bao nhiêu, rồi thử [thêm index](https://steelreed.com/posts/database-phan-3/) đã. Vẫn chậm thì hẵng thêm cột đếm. Bảng `comment` vẫn là nguồn đúng, cột đếm chỉ là bản chép. Tăng cột đếm bằng `comment_count = comment_count + 1` trong cùng transaction với lệnh thêm bình luận. Viết thêm một câu so cột đếm với số bình luận thật, chạy mỗi đêm, có dòng nào lệch thì báo.

Muốn tập tách bảng từ đầu thì làm [bài tập thư viện](https://steelreed.com/posts/database-bai-tap-thu-vien/).

## Bài tập

### Bài 1: Kiểm tra schema có thật sự đạt 3NF

AI thiết kế ba bảng sau và ghi "đã normalize tới 3NF". Tìm những chỗ sai, chỗ nào nguy hiểm nhất, và sửa.

```sql
CREATE TABLE customer (id BIGINT PRIMARY KEY, name VARCHAR(100),
  email VARCHAR(100), zip VARCHAR(10), city VARCHAR(50));
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT,
  customer_email VARCHAR(100), created_at DATETIME);
CREATE TABLE order_item (order_id BIGINT, product_id BIGINT, qty INT,
  PRIMARY KEY (order_id, product_id));
```

::::deep[Lời giải Bài 1]
Nguy hiểm nhất là `order_item` thiếu giá lúc mua. Tổng tiền của đơn cũ sẽ tính theo giá hôm nay. Thêm `unit_price NOT NULL`, và viết một test: tạo đơn lúc giá 100, đổi giá sản phẩm thành 120, doanh thu đơn cũ vẫn phải là 100.

`orders.customer_email` phụ thuộc bắc cầu qua `customer_id` nên vi phạm 3NF. Bỏ cột này. Nếu shop thật sự cần giữ email nhận hoá đơn của riêng đơn đó thì đổi tên thành `invoice_email` cho khỏi nhầm.

`city` cũng phụ thuộc bắc cầu qua `zip`. Nhiều hệ thống chấp nhận chuyện này, vì một mã bưu chính không phải lúc nào cũng ứng với một thành phố. Giữ được, nhưng ghi lại là mình cố ý.

Cuối cùng, các cột bắt buộc đang thiếu `NOT NULL`, và chưa có khoá ngoại nào.
::::

### Bài 2: comment_count thấp hơn số bình luận thật

Một tuần sau khi thêm `post.comment_count`, câu đối chiếu báo 2.314 bài bị lệch. Số đếm luôn thấp hơn số thật, và chỉ lệch ở những bài đông người bình luận. Code đọc `comment_count`, cộng 1 trong Java, rồi chạy `UPDATE post SET comment_count = ?`. Vì sao lệch, 15 phút đầu làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Hai người bình luận cùng lúc, hai request cùng đọc được 10 và cùng ghi 11. Một lần cộng bị mất, tên của lỗi này là lost update. Bài ít người xem thì hiếm khi có hai người bình luận cùng lúc nên không lệch.

Bảng `comment` vẫn đúng, nên việc trước mắt là chạy một job đếm lại từ đó cho 2.314 bài, chia thành từng lô, rồi đối chiếu lại cho tới khi hết lệch.

Sửa gốc là để database tự cộng: `SET comment_count = comment_count + 1`, cùng transaction với lệnh thêm bình luận. Câu đối chiếu thì cho chạy định kỳ và báo khi có lệch.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| normalization | /ˌnɔːməlaɪˈzeɪʃn/ | chuẩn hoá | "I normalize to third normal form first and only denormalize with evidence." |
| denormalization | /diːˌnɔːməlaɪˈzeɪʃn/ | phi chuẩn hoá | "Denormalization trades write complexity for faster reads." |
| anomaly | /əˈnɒməli/ | dị thường, lỗi dữ liệu | "Storing the customer's phone in every order row causes update anomalies." |
| functional dependency | /ˈfʌŋkʃənl dɪˈpendənsi/ | phụ thuộc hàm | "There's a functional dependency from zip code to city." |
| partial dependency | /ˈpɑːʃl dɪˈpendənsi/ | phụ thuộc một phần khoá | "Product name depends only on product_id, which is a partial dependency." |
| transitive dependency | /ˈtrænsətɪv dɪˈpendənsi/ | phụ thuộc bắc cầu | "City depends on the key only through zip code, a transitive dependency." |
| multivalued dependency | /ˌmʌltiˈvæljuːd dɪˈpendənsi/ | phụ thuộc đa trị | "Skills and languages are independent multivalued dependencies." |
| candidate key | /ˈkændɪdət kiː/ | khoá ứng viên | "Both email and user_id are candidate keys; we chose user_id as the primary key." |
| spurious tuple | /ˈspjʊəriəs ˈtjuːpl/ | dòng giả sinh ra khi join | "Splitting the table without the business rule would create spurious tuples on join." |
| source of truth | /sɔːs əv truːθ/ | nguồn dữ liệu gốc | "The orders table is the source of truth; the counter is just a cache." |
| expand–contract migration | /ɪkˈspænd ˈkɒntrækt/ | đổi schema kiểu mở rộng rồi thu hẹp, không downtime | "I'd split the table with an expand–contract migration so every step can be rolled back." |
| lossless decomposition | /ˈlɒsləs ˌdiːkɒmpəˈzɪʃn/ | tách bảng không mất thông tin | "A normal-form decomposition must be lossless: joining the pieces gives back exactly the original rows." |
