---
title: "Database: chuẩn hoá dữ liệu 1NF–5NF và phi chuẩn hoá"
description: "Vì sao số điện thoại khách lệch giữa các đơn: ba loại anomaly, phụ thuộc hàm, các normal form 1NF–5NF, khi nào cố ý denormalize, và cách duyệt schema do AI sinh."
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
```mermaid
flowchart LR
  A["SĐT của Lan<br/>chép ở 120 dòng đơn"] --> B["đổi số<br/>job sửa 37 dòng"]
  B --> C["83 dòng còn số cũ"]
  D["chuẩn hoá<br/>1 dòng customer"] --> E["đổi 1 dòng<br/>không thể lệch"]
```

- Normalization là tách bảng để **mỗi sự thật lưu một chỗ**; lưu nhiều chỗ thì sửa, thêm, xoá đều dễ lệch.
- Liệt kê phụ thuộc hàm `A → B` trước; mỗi vế trái là khoá của một bảng riêng.
- 1NF đến BCNF cùng một ý: cột phụ thuộc "the key, the whole key, and nothing but the key".
- 4NF, 5NF tuỳ quy tắc nghiệp vụ; giá lúc mua là ảnh chụp lịch sử, không phải bản trùng.
- OLTP dừng ở 3NF/BCNF; denormalize khi có số đo, **một nguồn sự thật** và ghi lý do.

**Đọc tiếp nếu:** bạn thiết kế schema, duyệt migration AI sinh, hoặc thấy số liệu lệch giữa hai bảng.
:::

::::sheet
### Vì sao cần normalization
Normalization là tách bảng để **mỗi sự thật chỉ lưu một chỗ**. Bảng "gộp tất cả" gây ba loại **anomaly** (dữ liệu sai khi sửa, thêm, xoá).

| Anomaly | Ví dụ bảng đơn hàng gộp |
| --- | --- |
| Update | Đổi số điện thoại phải sửa 3 dòng |
| Insert | Không thêm được sản phẩm chưa ai mua |
| Delete | Xoá đơn 1 là mất luôn "P2 tên Mouse" |

### Các dạng chuẩn lần lượt
Mọi dạng chuẩn là quy tắc về **phụ thuộc hàm** `A → B` (biết A thì xác định duy nhất B). Dạng sau bao hàm dạng trước.

```mermaid
flowchart TD
  A["1NF: mỗi ô một giá trị"] --> B["2NF: phụ thuộc cả khoá ghép"]
  B --> C["3NF: không bắc cầu PK → X → Y"]
  C --> D["BCNF: vế trái luôn là superkey"]
  D --> E["4NF: không gộp hai tập độc lập"]
  E --> F["5NF: chỉ tách khi có quy tắc vòng"]
```

### 2NF và 3NF qua ví dụ
Cột không khoá mô tả **"the key, the whole key, and nothing but the key"**. Vi phạm thì tách thông tin lặp ra bảng riêng.

- 2NF: `product_name` chỉ phụ thuộc `product_id`, tách bảng `product`
- 3NF: `emp_id → zip → city`, tách bảng `zip_code`
- Giá lúc mua trong `order_item` là ảnh chụp lịch sử, không vi phạm

### 4NF và 5NF
4NF và 5NF **phụ thuộc quy tắc nghiệp vụ**, không nhìn dữ liệu mà biết được. Trước khi tách, hỏi: giữa các cột có quy tắc nào không?

| Bảng | Khi nào tách |
| --- | --- |
| `(emp, skill, language)` | Kỹ năng và ngôn ngữ độc lập: 4NF |
| `(agent, company, product)` | Chỉ khi có quy tắc vòng: 5NF |

### Denormalize có chủ ý
Normalization tối ưu cho ghi đúng, đổi lại đọc phải join. **Thiết kế normalized trước**, chỉ denormalize khi có số đo.

- Có số đo: query nào chậm, bao nhiêu, ở tải nào
- Mỗi bản sao có **một nguồn sự thật** và cơ chế đồng bộ
- Ghi lý do vào migration hoặc ADR

### Ghi nhớ
- 2NF chỉ có ý nghĩa với khoá ghép.
- Bảng đạt 3NF vẫn có thể chưa đạt BCNF.
- Cột JSON hợp khi luôn đọc-ghi cả khối.
- `comment_count` cập nhật bằng `c = c + 1` nguyên tử.
### Điểm phỏng vấn
- 2NF khác 3NF? → 2NF: phụ thuộc một phần khoá; 3NF: phụ thuộc bắc cầu.
- Khi nào denormalize? → Có số đo, một nguồn sự thật, ghi lý do.
- Giá lúc mua có phải dữ liệu trùng? → Không, là ảnh chụp lịch sử cần lưu.
### Lỗi thường gặp
- Coi dữ liệu lặp giữa các dòng là lỗi 1NF (thật ra 2NF/3NF).
- Tách bảng ba cột theo 5NF khi không có quy tắc vòng.
- Lưu `phone1`, `phone2`, `phone3` thay vì bảng con.
::::

## 1. Vấn đề

Bảng `orders` lưu số điện thoại khách ở mọi dòng. Lan có 120 đơn rồi đổi số; job cập nhật chỉ sửa đơn 30 ngày gần nhất: 37 dòng. 83 dòng còn số cũ, shipper đơn đổi trả gọi vào số đã bỏ.

## 2. Ý chính

Một sự thật chép vào nhiều dòng thì mỗi lần ghi phải sửa đủ mọi bản; sót một bản là dữ liệu tự mâu thuẫn, không ai báo lỗi. Gốc rễ là **phụ thuộc hàm** (`A → B`: biết A thì ra duy nhất B). Trong bảng `order_line(order_id, product_id, customer_phone, product_name, qty)`, khoá là `(order_id, product_id)`, nhưng số điện thoại chỉ cần `order_id`, tên sản phẩm chỉ cần `product_id`, nên bị chép lại. Ba **anomaly**: update phải sửa đủ mọi bản, insert không thêm được sản phẩm chưa ai mua, delete đơn mất luôn tên sản phẩm.

| Dạng | Dấu hiệu trong bảng | Sửa |
| --- | --- | --- |
| 1NF | ô chứa danh sách, cột `phone1`, `phone2` | bảng con |
| 2NF | cột phụ thuộc một phần khoá ghép | tách theo phần khoá đó |
| 3NF | `PK → X → Y`, X không phải khoá | tách theo X |
| BCNF | vế trái không phải superkey | tách, có thể mất một constraint |

### 2.1 Khi nào dừng, khi nào phá luật?

| Quyết định | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Normalize tới 3NF/BCNF | mặc định cho OLTP | |
| Tách 4NF, 5NF | quy tắc nghiệp vụ đã xác nhận | chưa chắc: tách sẽ sinh dòng giả |
| Lưu ảnh chụp (giá lúc mua) | giá trị phải đứng yên theo thời gian | cần giá trị mới nhất |
| Denormalize (cột đếm) | đã đo query chậm, có một nguồn sự thật | chưa đo |

## 3. Trong SQL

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

Đổi số điện thoại giờ là sửa một dòng `customer`. Với MongoDB, "nhúng hay tham chiếu" chính là câu hỏi normalization.

::::deep[BCNF, 4NF và denormalize có kỷ luật]
- **BCNF**: mỗi vế trái của phụ thuộc hàm là superkey. Ví dụ hay gặp: `(student, subject) → teacher` và `teacher → subject`; tách ra thì mất constraint "mỗi sinh viên một giáo viên mỗi môn", phải giữ bằng UNIQUE hoặc trong code.
- **4NF**: `(student, course, hobby)` với khoá học và sở thích độc lập nhau: mỗi khoá × mỗi sở thích một dòng. Tách thành hai bảng.
- **5NF**: chỉ tách ba cột thành ba bảng hai cột khi nghiệp vụ xác nhận quy tắc vòng; không thì join lại sinh dòng giả.
- **Denormalize có kỷ luật**: một nguồn sự thật, cập nhật nguyên tử (`c = c + 1`) trong cùng transaction, truy vấn đối soát trả 0 dòng, lý do ghi trong ADR.
::::

## 4. Làm việc với AI

**Giao cho AI:** liệt kê phụ thuộc hàm từ mô tả nghiệp vụ, đề xuất cách tách bảng, viết migration expand–contract và truy vấn đối soát.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi bảng có danh sách phụ thuộc hàm, mọi vế trái đều là khoá.
- [ ] Cột chép từ bảng khác ghi rõ là ảnh chụp hay bản sao cần đồng bộ.
- [ ] Mỗi cột đếm, cột tổng có một nguồn sự thật và lệnh cập nhật nguyên tử.
- [ ] Có truy vấn đối soát, trả 0 dòng khi dữ liệu đúng.

## 5. Bài tập

### Bài 1: Duyệt schema AI viết

AI ghi "đã normalize tới 3NF". Tìm chỗ sai, chỉ ra chỗ nguy hiểm nhất, sửa.

```sql
CREATE TABLE customer (id BIGINT PRIMARY KEY, name VARCHAR(100),
  email VARCHAR(100), zip VARCHAR(10), city VARCHAR(50));
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT,
  customer_email VARCHAR(100), created_at DATETIME);
CREATE TABLE order_item (order_id BIGINT, product_id BIGINT, qty INT,
  PRIMARY KEY (order_id, product_id));
```

::::deep[Lời giải Bài 1]
- **Nguy hiểm nhất: `order_item` thiếu giá lúc mua.** Tổng đơn phải tính lại theo giá hiện tại, nên tăng giá hôm nay làm doanh thu tháng trước đổi theo. Thêm `unit_price NOT NULL`. Test: tạo đơn giá 100, đổi giá sản phẩm thành 120, doanh thu đơn cũ vẫn phải là 100.
- `orders.customer_email`: `order_id → customer_id → customer_email` là bắc cầu, vi phạm 3NF. Bỏ cột, hoặc đổi tên `invoice_email` nếu đó là thuộc tính riêng của đơn.
- `customer.zip → city`: bắc cầu; nhiều hệ thống chấp nhận vì mã bưu chính không ánh xạ sạch một-một với thành phố. Ghi rõ quyết định.
- Thiếu `NOT NULL` và foreign key.
::::

### Bài 2: Đọc sự cố số đếm lệch

Một tuần sau khi thêm `post.comment_count`, truy vấn đối soát trả 2.314 bài lệch, cột đếm luôn **nhỏ hơn** số thật, chỉ ở bài đông bình luận. Code đọc `comment_count`, cộng 1 trong Java, rồi `UPDATE post SET comment_count = ?`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** lost update. Hai request cùng đọc 10, cùng ghi 11; chỉ lệch khi ghi đồng thời nên bài đông mới bị. Bảng `comment` vẫn đúng vì là nguồn sự thật.
- **15 phút:** job tính lại `comment_count` từ `comment` cho 2.314 bài theo lô, xác nhận đối soát về 0.
- **Sửa gốc:** `SET comment_count = comment_count + 1` trong cùng transaction với insert; đối soát chạy định kỳ có cảnh báo.
::::

## Tóm tắt

- Mỗi sự thật lưu một chỗ; chép nhiều chỗ là sinh anomaly.
- Viết phụ thuộc hàm trước, mỗi vế trái thành khoá của một bảng.
- "The key, the whole key, and nothing but the key."
- Giá lúc mua là ảnh chụp lịch sử, không phải bản trùng.
- Denormalize khi có số đo, một nguồn sự thật và truy vấn đối soát.

Đọc thêm: [Bài tập thư viện](/posts/database-bai-tap-thu-vien).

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
