---
title: "Database: chuẩn hoá dữ liệu 1NF–5NF và phi chuẩn hoá"
description: "Vì sao số điện thoại khách lệch giữa các đơn: ba loại anomaly, phụ thuộc hàm, các dạng chuẩn 1NF–5NF, khi nào cố ý phi chuẩn hoá, và cách duyệt schema do AI sinh."
date: 2026-11-17
area: database
level: mid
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

- Chuẩn hoá là tách bảng để **mỗi sự thật lưu một chỗ**; lưu nhiều chỗ thì sửa, thêm, xoá đều dễ lệch.
- Liệt kê phụ thuộc hàm `A → B` trước; mỗi vế trái là khoá của một bảng riêng.
- 1NF đến BCNF cùng một ý: cột phụ thuộc "the key, the whole key, and nothing but the key".
- 4NF, 5NF tuỳ quy tắc nghiệp vụ; giá lúc mua là ảnh chụp lịch sử, không phải bản trùng.
- OLTP dừng ở 3NF/BCNF; phi chuẩn hoá khi có số đo, **một nguồn sự thật** và ghi lý do.

**Đọc tiếp nếu:** bạn thiết kế schema, duyệt migration AI sinh, hoặc thấy số liệu lệch giữa hai bảng.
:::

::::sheet
### Vì sao cần chuẩn hoá
Chuẩn hoá là tách bảng để **mỗi sự thật chỉ lưu một chỗ**. Bảng "gộp tất cả" gây ba loại **anomaly** (dữ liệu sai khi sửa, thêm, xoá).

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

### Phi chuẩn hoá có chủ ý
Chuẩn hoá tối ưu cho ghi đúng, đổi lại đọc phải join. **Thiết kế chuẩn hoá trước**, chỉ phi chuẩn hoá khi có số đo.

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
- Khi nào phi chuẩn hoá? → Có số đo, một nguồn sự thật, ghi lý do.
- Giá lúc mua có phải dữ liệu trùng? → Không, là ảnh chụp lịch sử cần lưu.
### Lỗi thường gặp
- Coi dữ liệu lặp giữa các dòng là lỗi 1NF (thật ra 2NF/3NF).
- Tách bảng ba cột theo 5NF khi không có quy tắc vòng.
- Lưu `phone1`, `phone2`, `phone3` thay vì bảng con.
::::

## 1. Vấn đề thật

Bảng `orders` lưu số điện thoại khách ở mọi dòng. Lan có 120 đơn rồi đổi số; job cập nhật chỉ sửa đơn 30 ngày gần nhất: 37 dòng. 83 dòng còn số cũ, shipper đơn đổi trả gọi vào số đã bỏ.

## 2. Vì sao dữ liệu lệch

**Ý chính:** một sự thật chép vào nhiều dòng thì mỗi lần ghi phải sửa đủ mọi bản; sót một bản là dữ liệu tự mâu thuẫn, không ai báo lỗi.

```mermaid
flowchart LR
  K["order_id + product_id"] --> Q["qty: đúng chỗ"]
  O["order_id"] --> C["customer_phone<br/>lặp theo từng sản phẩm"]
  P["product_id"] --> N["product_name<br/>lặp theo từng đơn"]
```

Gốc rễ là **phụ thuộc hàm** (`A → B`: biết A thì ra duy nhất B). Khoá là `(order_id, product_id)`, nhưng số điện thoại chỉ cần `order_id`, tên sản phẩm chỉ cần `product_id`, nên bị chép lại:

**Ý chính:** một sự thật lưu ở nhiều dòng thì sửa, thêm, xoá đều dễ làm sai dữ liệu.

| order_id | customer_name | customer_phone | product_id | product_name | qty |
| --- | --- | --- | --- | --- | --- |
| 1 | Lan | 0901 | P1 | Keyboard | 1 |
| 1 | Lan | 0901 | P2 | Mouse | 2 |
| 2 | Lan | 0901 | P1 | Keyboard | 1 |

| Anomaly | Với bảng gộp trên |
| --- | --- |
| **Update** | Lan đổi số điện thoại: sửa 3 dòng, sót một là mâu thuẫn |
| **Insert** | "Monitor" chưa ai mua: không có `order_id` để thêm |
| **Delete** | Xoá đơn 1: mất luôn "P2 tên Mouse" |

Lỗi này không riêng SQL: document MongoDB nhúng thông tin khách, bản sao trong cache, file Excel đều lệch y hệt khi chỉ sửa một bản.

## 3. Mô hình tư duy

**Ý chính:** viết ra phụ thuộc hàm, mỗi vế trái thành khoá của một bảng; dạng chuẩn chỉ là tên từng kiểu vi phạm.

| Dạng | Dấu hiệu trong bảng | Sửa |
| --- | --- | --- |
| 1NF | ô chứa danh sách, cột `phone1`, `phone2` | bảng con |
| 2NF | cột phụ thuộc một phần khoá ghép | tách theo phần khoá đó |
| 3NF | `PK → X → Y`, X không phải khoá | tách theo X |
| BCNF | vế trái không phải superkey | tách, có thể mất một ràng buộc |
| 4NF | hai tập độc lập trong một bảng | mỗi tập một bảng |
| 5NF | ba cột có quy tắc vòng | ba bảng hai cột |

| Quyết định | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Chuẩn hoá tới 3NF/BCNF | mặc định cho OLTP | |
| Tách 4NF, 5NF | hai tập độc lập, quy tắc vòng đã xác nhận | chưa chắc: tách sẽ sinh dòng giả |
| Lưu ảnh chụp (giá lúc mua) | giá trị phải đứng yên theo thời gian | cần giá trị mới nhất |
| Phi chuẩn hoá (cột đếm) | đã đo query chậm, có một nguồn sự thật | chưa đo |
| Cột JSON | luôn đọc-ghi cả khối | cần ràng buộc, join, lọc phần tử |

## 4. Trong SQL và Java

**Ý chính:** bảng gộp ở mục 2 tách thành bốn bảng, mỗi bảng lấy một vế trái làm khoá.

```sql
CREATE TABLE customer (               -- customer_id → name, phone
  id    BIGINT PRIMARY KEY,
  name  VARCHAR(100) NOT NULL,
  phone VARCHAR(15)  NOT NULL
);
CREATE TABLE product (                -- product_id → name
  id   VARCHAR(10)  PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE orders (                 -- order_id → customer_id
  id          BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);
CREATE TABLE order_item (             -- (order_id, product_id) → qty, giá lúc mua
  order_id   BIGINT        NOT NULL,
  product_id VARCHAR(10)   NOT NULL,
  qty        INT           NOT NULL,
  unit_price DECIMAL(12,0) NOT NULL,
  PRIMARY KEY (order_id, product_id),
  FOREIGN KEY (order_id)   REFERENCES orders(id),
  FOREIGN KEY (product_id) REFERENCES product(id)
);
```

Đổi số điện thoại giờ là sửa một dòng `customer`; `unit_price` ở lại `order_item` vì là giá lúc mua. Trong JPA, mỗi bảng là một entity; danh sách số điện thoại thành bảng con qua `@ElementCollection`.

Ngôn ngữ khác: Go, Node.js, C# dùng cùng schema; với MongoDB, "nhúng hay tham chiếu" chính là câu hỏi chuẩn hoá. Ví dụ chạy trên MySQL 8.4; nền ở [bảng, khoá chính](/posts/database) và [ERD, khoá ngoại](/posts/database-erd-join-group-by), luyện tay ở [bài tập thư viện](/posts/database-bai-tap-thu-vien). Ví dụ từng dạng chuẩn nằm trong các mục gập.

::::deep[Khái niệm nền: phụ thuộc hàm, superkey, candidate key]
**Khái niệm nền: phụ thuộc hàm**

| Khái niệm | Nghĩa |
| --- | --- |
| **Phụ thuộc hàm** `A → B` | Biết A thì ra **duy nhất** B (`product_id → product_name`, `zip_code → city`) |
| **Superkey** | Tập cột xác định duy nhất một dòng |
| **Candidate key** | Superkey tối thiểu; PK là một candidate key được chọn |
| **Thuộc tính khoá** (prime attribute) | Cột nằm trong một candidate key |

```mermaid
flowchart LR
  N1["1NF<br/>giá trị nguyên tử"] --> N2["2NF<br/>không phụ thuộc<br/>một phần khoá"] --> N3["3NF<br/>không phụ thuộc<br/>bắc cầu"] --> BC["BCNF<br/>mọi định thức<br/>là candidate key"] --> N4["4NF<br/>không có phụ thuộc<br/>đa trị độc lập"] --> N5["5NF<br/>không còn<br/>phụ thuộc kết nối"]
```

Dạng sau bao hàm dạng trước; hệ thống OLTP thường dừng ở **3NF/BCNF**.
::::

::::deep[Thêm về anomaly và phụ thuộc hàm]
- Mọi dạng chuẩn là quy tắc *cột nào được xác định cột nào*, nên liệt kê phụ thuộc hàm trước.
- Delete anomaly còn một dạng nữa: xoá hết đơn của một khách là mất số điện thoại của khách.
- Phụ thuộc hàm tiếng Anh là functional dependency. Candidate key là superkey tối thiểu: bỏ cột nào cũng không còn là superkey.
- OLTP là xử lý giao dịch: nhiều ghi nhỏ. 4NF, 5NF hiếm gặp nhưng phỏng vấn senior đôi khi hỏi.
::::

::::deep[1NF: mỗi ô một giá trị nguyên tử]
**Ý chính:** mỗi ô một giá trị **nguyên tử** (atomic), không nhóm cột lặp, mỗi dòng có khoá.

| user_id | name | phones |
| --- | --- | --- |
| 1 | Minh | 0901111111, 0902222222 |

Nhóm cột `phone1`, `phone2`, `phone3` cũng vi phạm. Sửa bằng bảng con:

```sql
CREATE TABLE app_user (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE user_phone (
  user_id BIGINT      NOT NULL,
  phone   VARCHAR(15) NOT NULL,
  PRIMARY KEY (user_id, phone),
  KEY idx_phone (phone),
  FOREIGN KEY (user_id) REFERENCES app_user(id)
);
```

:::tradeoff[Cột JSON/mảng hay bảng con]{level=mid}
"Nguyên tử" tuỳ **cách truy vấn**. Cột `JSON` hay mảng PostgreSQL hợp khi luôn đọc-ghi cả khối (cấu hình UI); đừng dùng khi cần ràng buộc, join hay tìm theo phần tử.
:::
::::

::::deep[Nhóm cột lặp và "nguyên tử" tương đối]
- Nhóm cột lặp vi phạm tinh thần 1NF: người có 4 số thì sao? Tìm "ai có số 0902..." phải `OR` ba cột.
- Cột `address` dạng chuỗi là nguyên tử nếu chỉ in nguyên văn, nhưng không nếu cần lọc theo tỉnh/thành.
- Cột `JSON` hay mảng vi phạm 1NF về hình thức.
::::

::::deep[2NF: không phụ thuộc vào một phần của khoá]
**Ý chính:** mọi cột không khoá phụ thuộc **toàn bộ** khoá chính; chỉ có ý nghĩa với khoá ghép.

Chi tiết đơn hàng, PK `(order_id, product_id)`:

| order_id | product_id | qty | product_name | unit_price_now |
| --- | --- | --- | --- | --- |
| 10 | P1 | 1 | Keyboard | 1290000 |
| 11 | P1 | 3 | Keyboard | 1290000 |

`product_name` chỉ phụ thuộc `product_id`: **vi phạm 2NF**. Sửa: tách `product(product_id, product_name, unit_price)`; `order_item` chỉ giữ `order_id, product_id, qty`.

:::pitfall[Giá lúc mua trong `order_item` không vi phạm 2NF]{level=mid}
`unit_price` trong `order_item` là "đơn 10 mua P1 giá X": phụ thuộc cả khoá, phải lưu vì giá sẽ đổi.
:::
::::

::::deep[2NF với PK một cột và ví dụ phòng ban]
- `qty` phụ thuộc **cả** `(order_id, product_id)` nên đúng 2NF; `product_name` vi phạm nên tên lặp ở mọi đơn.
- Bảng PK một cột đã đạt 1NF thì tự động đạt 2NF.
- Ví dụ kinh điển cùng ý: nhân viên khoá ghép (mã nhân viên, mã phòng ban); tên phòng ban chỉ phụ thuộc mã phòng ban nên tách ra.
- **Giá tại thời điểm mua** là một sự thật khác, không phải dữ liệu trùng. Phân biệt "dữ liệu trùng lặp" với "ảnh chụp lịch sử" là dấu hiệu của người hiểu nghiệp vụ.
::::

::::deep[3NF: không phụ thuộc bắc cầu]
**Ý chính:** không có chuỗi `PK → X → Y` với X không phải khoá.

| emp_id | name | zip | city | province |
| --- | --- | --- | --- | --- |
| 1 | Hai | 700000 | Thu Duc | HCMC |
| 2 | Nga | 700000 | Thu Duc | HCMC |

`emp_id → zip` và `zip → city, province`, nên `city`, `province` phụ thuộc bắc cầu vào `emp_id`: đổi tên thành phố là sửa mọi nhân viên ở đó. Sửa: tách `zip_code(zip, city, province)`; `employee(emp_id, name, zip)`.

Mẹo nhớ: cột không khoá mô tả *"the key (1NF), the whole key (2NF), and nothing but the key (3NF)"*.
::::

::::deep[BCNF: dạng chuẩn hay bị bỏ qua]
**Ý chính:** mọi phụ thuộc hàm không tầm thường `X → Y` có X là superkey; 3NF còn cho ngoại lệ khi Y là thuộc tính khoá.

`(student, subject, teacher)`, mỗi giáo viên dạy một môn; candidate key `(student, subject)` và `(student, teacher)`. Có `teacher → subject` mà `teacher` không phải superkey: đạt 3NF (`subject` là thuộc tính khoá), **chưa đạt BCNF**.

:::tradeoff[Dừng ở 3NF hay tách tiếp lên BCNF]{level=senior}
Tách `teacher_subject(teacher PK, subject)` + `student_teacher(student, teacher)` thì hết lặp, nhưng "mỗi sinh viên một giáo viên cho mỗi môn" không còn kiểm bằng unique constraint đơn giản. Vì thế có lúc dừng ở 3NF.
:::
::::

::::deep[Ví dụ BCNF đầy đủ]
- Bảng `(student, subject, teacher)`: mỗi giáo viên chỉ dạy một môn, mỗi sinh viên học mỗi môn với một giáo viên.
- Ở bảng chưa tách, "thầy X dạy môn Y" bị lặp theo mỗi sinh viên.
- Khác biệt với 3NF: BCNF áp cho **mọi** phụ thuộc hàm, bỏ ngoại lệ thuộc tính khoá.
::::

::::deep[4NF: phụ thuộc đa trị]
**Ý chính:** đừng gộp hai tập giá trị **độc lập** của cùng một khoá vào một bảng.

**Phụ thuộc đa trị** (multivalued dependency) `A ↠ B`: mỗi A gắn với một **tập** B, độc lập với các cột còn lại.

| emp | skill | language |
| --- | --- | --- |
| Hai | Java | English |
| Hai | Java | Japanese |
| Hai | SQL | English |
| Hai | SQL | Japanese |

Đạt BCNF (PK cả ba cột), nhưng phải lưu **tích Descartes** kỹ năng × ngôn ngữ: thêm một kỹ năng là thêm N dòng. Sửa: `employee_skill(emp, skill)` và `employee_language(emp, language)`.

:::pitfall[Chỉ tách 4NF khi hai tập thật sự độc lập]{level=mid}
Học Piano kéo theo sở thích Âm nhạc thì `(student, course, hobby)` **không** tách. Chỉ vi phạm khi `student ↠ course` và `student ↠ hobby` **độc lập**.
:::
::::

::::deep[Ví dụ 4NF sinh viên, khoá học, sở thích và định nghĩa 4NF hay bị nói chưa chuẩn]
- Định nghĩa: bảng ở **4NF** khi đạt BCNF và không có phụ thuộc đa trị không tầm thường nào mà vế trái không phải superkey. Tách mỗi tập độc lập ra một bảng.
- Hay gặp câu "4NF = đạt 3NF + không có phụ thuộc đa giá trị". Theo định nghĩa chính thức, điều kiện tiên quyết là **BCNF**.
- Phụ thuộc đa trị hay bị diễn giải rối. Điểm mấu chốt là **hai tập giá trị độc lập với nhau** cùng gắn vào một khoá.
- Lưu đủ tích Descartes để bảng không "nói dối" (kiểu Hai chỉ biết tiếng Nhật khi làm SQL).
- Thực tế 4NF thường đạt "tự nhiên" nếu mỗi quan hệ n-n có một bảng trung gian riêng. Lỗi 4NF hay xuất hiện khi ai đó gộp hai bảng trung gian thành một.
- **Chỉ tách khi hai tập thật sự độc lập; nếu giữa chúng có quy tắc nghiệp vụ thì bảng ba cột là một sự thật hợp lệ.** Ví dụ này hay được dẫn bằng câu "mỗi khoá học tương ứng với một sở thích". Trước khi tách, hỏi: "giữa hai cột này có quy tắc nghiệp vụ nào không?".
- Ví dụ này (sinh viên, khoá học, sở thích) cùng cấu trúc với bảng kỹ năng × ngôn ngữ. Khoá học và sở thích của một sinh viên độc lập, nên tách thành hai bảng.
::::

::::deep[5NF: phụ thuộc kết nối]
**Ý chính:** chỉ tách bảng ba cột thành ba bảng hai cột khi có **quy tắc vòng**.

**5NF** (Project-Join Normal Form): đạt 4NF và mọi **phụ thuộc kết nối** (join dependency) đều suy ra từ candidate key.

Quy tắc ví dụ: "**nếu** đại lý A đại diện hãng C, **và** A bán loại P, **và** C sản xuất P, **thì** A bán P của C".

| agent | company | product |
| --- | --- | --- |
| A1 | Sony | TV |
| A1 | Sony | Camera |
| A1 | Canon | Camera |

Có quy tắc này, bảng 3 cột là join của `agent_company`, `agent_product`, `company_product`: tách ra thì mỗi sự thật ghi một lần.

:::pitfall[Tách theo 5NF khi không có quy tắc vòng sẽ sinh dòng giả]{level=senior}
A1 chỉ bán *một số* tổ hợp cụ thể thì bảng đã ở 5NF; tách rồi join lại sinh dòng giả (spurious tuples).
:::
::::

::::deep[Ví dụ 5NF môn học, giáo viên, kỳ học: quy tắc vòng hay bị bỏ sót]
Nói dễ hiểu về 5NF: giả sử tách bảng thành bảng nhỏ rồi join lại **ra đúng bảng ban đầu (không mất, không thừa dòng)**. Nếu phép tách đó không suy ra từ khoá thì bảng chưa ở 5NF. 5NF phụ thuộc vào **quy tắc nghiệp vụ**, không nhìn dữ liệu mà biết được.

Ví dụ đại lý: giữ 3 cột thì mỗi lần A1 nhận hãng mới phải tự chèn mọi tổ hợp, dễ sai. Không có quy tắc vòng thì không được tách.

Ví dụ hay gặp (môn học, giáo viên, kỳ học) tách bảng ba cột thành ba bảng hai cột nhưng **không nêu quy tắc vòng** làm phép tách không mất thông tin. Quy tắc cần có: "nếu giáo viên dạy được môn X, **và** giáo viên dạy trong kỳ K, **và** môn X mở trong kỳ K, **thì** giáo viên dạy X trong kỳ K".

Có quy tắc này thì tách đúng; không có thì giữ bảng ba cột (xem khối cạm bẫy ngay trên). Với giả định đó, khoá là cả ba cột. Thử câu hỏi "kỳ sau thầy John chưa biết dạy môn nào thì lưu thế nào?". Nó cho thấy "John dạy được môn X" và "John dạy kỳ 3" là những sự thật riêng, nên tách thành các bảng hai cột.
::::

::::deep[Phi chuẩn hoá: khi nào phá luật]
**Ý chính:** chuẩn hoá tối ưu cho ghi đúng, đổi lại đọc phải join.

:::tradeoff[Chuẩn hoá hay phi chuẩn hoá]{level=senior}
| Kỹ thuật | Ví dụ | Cái giá |
| --- | --- | --- |
| Cột đếm/tổng lưu sẵn | `post.comment_count` | Cần `UPDATE ... SET c = c + 1` nguyên tử |
| Sao chép cột tránh join | `order.customer_name` | Lệch khi đổi tên; ổn nếu là "tên lúc đặt hàng" |
| Materialized view, read model (CQRS), search index | Doanh thu theo ngày, Elasticsearch | Dữ liệu trễ / eventual consistency |

1. **Chuẩn hoá trước (3NF/BCNF)**; có số đo mới phi chuẩn hoá: query nào chậm, bao nhiêu, ở tải nào.
2. Mọi bản sao có **một nguồn sự thật** (source of truth) và cơ chế đồng bộ (trigger, cùng transaction, event).
3. Ghi lý do vào migration hoặc ADR.
:::
::::

::::deep[Ví dụ booking.total_amount và bài liên quan]
- Hệ thống thật thường cố ý **phi chuẩn hoá** (denormalize) vài chỗ như bảng trên.
- Cột đếm/tổng phải cập nhật đồng bộ; ghi đồng thời dễ sai nếu không dùng lệnh nguyên tử.
- `order.customer_name` là sao chép cột để tránh join; có thể lệch khi khách đổi tên, chấp nhận được nếu nghĩa là "tên lúc đặt hàng".
- Materialized view / bảng báo cáo (doanh thu theo ngày): dữ liệu trễ, cần job làm mới.
- Read model riêng (CQRS), search index (đẩy sang Elasticsearch): eventual consistency, cần đồng bộ qua outbox/CDC.
- Star schema cho OLAP (bảng fact + dimension) không dùng cho OLTP.
- Số đo cần có: query nào chậm, chậm bao nhiêu, ở tải bao nhiêu. Ghi lý do để người sau không "sửa lại cho chuẩn" rồi làm hỏng hiệu năng.

Ví dụ làm trọn vẹn: `booking.total_amount` trong [Đặt vé máy bay: booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su). Tổng tính được từ `booking_line` nhưng vẫn lưu, vì là số đã chốt lúc checkout. Đủ ba nguyên tắc: các dòng là nguồn sự thật, header ghi cùng transaction và có CHECK, truy vấn đối soát định kỳ phải trả 0 dòng.

[Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template) đặt chuẩn hoá và phi chuẩn hoá vào cả quy trình thiết kế (access pattern, table template, khoá ngoại, JSON, view). [Case study data modeling](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich) áp chúng vào sáu bài toán.
::::

## 5. Làm việc với AI

**Ý chính:** AI sinh schema chạy được rất nhanh nhưng không biết quy tắc nghiệp vụ, thứ quyết định cột nào là ảnh chụp, có tách 4NF, 5NF không.

**Giao cho AI:** liệt kê phụ thuộc hàm từ mô tả nghiệp vụ, đề xuất cách tách bảng, viết migration expand–contract và truy vấn đối soát.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi bảng có danh sách phụ thuộc hàm, mọi vế trái đều là khoá.
- [ ] Không có cột danh sách (`tags = 'java,spring,backend'`) hay nhóm `phone1`, `phone2`.
- [ ] Cột chép từ bảng khác ghi rõ là ảnh chụp hay bản sao cần đồng bộ.
- [ ] Mỗi cột đếm, cột tổng có một nguồn sự thật và lệnh cập nhật nguyên tử `c = c + 1`.
- [ ] Không tách 4NF, 5NF khi chưa xác nhận quy tắc nghiệp vụ.
- [ ] Có truy vấn đối soát, trả 0 dòng khi dữ liệu đúng.

**Prompt mẫu:**

```text
Đây là mô tả nghiệp vụ và DDL hiện tại.
1. Liệt kê mọi phụ thuộc hàm, đánh dấu cái nào là giả định của bạn.
2. Với từng bảng, chỉ ra dạng chuẩn cao nhất nó đạt và phụ thuộc nào vi phạm.
3. Cột nào chép từ bảng khác? Hỏi tôi đó là ảnh chụp lịch sử hay bản sao.
4. Đề xuất bảng tách và migration expand-contract, mỗi bước rollback được.
Chưa viết migration cho tới khi tôi xác nhận danh sách ở bước 1 và 3.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán trên schema người khác viết: tìm phụ thuộc sai chỗ, chọn có hay không bản sao, đọc sự cố số đếm lệch.

### Bài 1: Duyệt schema AI viết

AI trả schema dưới đây, kèm lời "đã chuẩn hoá tới 3NF". Tìm chỗ sai, chỉ ra chỗ nguy hiểm nhất, rồi sửa.

```sql
CREATE TABLE customer (id BIGINT PRIMARY KEY, name VARCHAR(100),
  email VARCHAR(100), zip VARCHAR(10), city VARCHAR(50));
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT,
  customer_email VARCHAR(100), created_at DATETIME);
CREATE TABLE order_item (order_id BIGINT, product_id BIGINT, qty INT,
  PRIMARY KEY (order_id, product_id));
```

::::deep[Lời giải Bài 1]
- **Nguy hiểm nhất: `order_item` thiếu giá lúc mua.** Tổng đơn phải tính lại theo `product.price` hiện tại, nên tăng giá hôm nay làm doanh thu tháng trước đổi theo. Đây không phải lỗi dạng chuẩn mà là thiếu một sự thật: giá lúc mua là ảnh chụp lịch sử. Thêm `unit_price DECIMAL(12,0) NOT NULL`.
- `orders.customer_email`: `order_id → customer_id → customer_email` là bắc cầu, **vi phạm 3NF**. Bỏ cột, hoặc đổi tên thành `invoice_email` nếu nghiệp vụ muốn "email nhận hoá đơn của đơn này" (khi đó là thuộc tính riêng của đơn).
- `customer.zip → city`: bắc cầu, đúng ra chưa đạt 3NF. Nhiều hệ thống chấp nhận vì mã bưu chính không ánh xạ sạch một-một với thành phố; ghi rõ quyết định.
- Thiếu `NOT NULL` và khoá ngoại: `orders.customer_id`, `order_item.order_id` trỏ được tới dòng không tồn tại.
- Test chứng minh lỗi đầu: tạo đơn với giá 100, đổi giá sản phẩm thành 120, tính lại doanh thu đơn cũ; kết quả phải vẫn là 100.
::::

### Bài 2: Chọn giữa hai thiết kế đếm bình luận

Trang chủ hiện 50 bài kèm số bình luận, 2.000 lượt tải mỗi giây, bảng `comment` 40 triệu dòng. AI đưa hai phương án: **A** `COUNT(*)` theo `post_id` mỗi lần đọc; **B** cột `post.comment_count` lưu sẵn. Chọn một, nêu lý do và điều kiện làm bạn đổi ý.

::::deep[Lời giải Bài 2]
- **Bắt đầu với A** cộng index `comment(post_id)`: một sự thật, không có gì để lệch. Đo p99 của truy vấn trang chủ ở tải thật.
- **Chuyển sang B** khi số đo cho thấy A là nút cổ chai (ví dụ 50 lần đếm mỗi trang đẩy p99 quá ngưỡng đã thống nhất). Khi đó bảng `comment` vẫn là nguồn sự thật, cột đếm cập nhật bằng `UPDATE post SET comment_count = comment_count + 1` trong **cùng transaction** với lệnh insert, và một truy vấn đối soát định kỳ phải trả 0 dòng.
- Đổi ý theo chiều ngược lại khi bình luận bị xoá, ẩn, kiểm duyệt nhiều trạng thái: mỗi trạng thái là một chỗ phải giữ cột đếm đúng.
- Ghi lý do vào migration hoặc ADR, để người sau không "chuẩn hoá lại" rồi làm chậm trang chủ.
::::

### Bài 3: Đọc sự cố số đếm lệch

Một tuần sau khi thêm `post.comment_count`, truy vấn đối soát trả 2.314 bài lệch, cột đếm luôn **nhỏ hơn** số thật, chỉ ở bài đông bình luận. Code: đọc `comment_count`, cộng 1 trong Java, rồi `UPDATE post SET comment_count = ?`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** lost update. Hai request cùng đọc 10, cùng ghi 11; chỉ lệch khi có ghi đồng thời nên bài đông bình luận mới bị. Bảng `comment` vẫn đúng vì là nguồn sự thật.
- **15 phút:** chạy job tính lại `comment_count` từ `comment` cho 2.314 bài (theo lô), xác nhận truy vấn đối soát về 0.
- **Sửa gốc:** cập nhật nguyên tử `SET comment_count = comment_count + 1` trong cùng transaction với insert; thêm truy vấn đối soát vào job định kỳ có cảnh báo. Cơ chế race này ở [race condition và lock](/posts/race-condition-volatile-deadlock).
::::

::::deep[Luyện thêm 1: Năm câu đố "bảng này ở dạng chuẩn nào?"]
| Bước | Kiểm tra | Dạng |
| --- | --- | --- |
| (1) | Ô nguyên tử, không nhóm cột lặp | 1NF |
| (2) | Không cột nào chỉ phụ thuộc một phần PK ghép | 2NF |
| (3) | Không có `PK → X → Y` với X không phải khoá | 3NF |

1. `Registration(RegistrationID PK, RegistrationDate, VolunteerID, LastName, FirstName, StreetAddress, City, State, Zip, Phone, Email)`. Tình nguyện viên 101 (cùng họ tên, địa chỉ, điện thoại, email) có hai lượt đăng ký.
2. Như câu 1, nhưng một cột gộp "City, State, Zip Code" (ví dụ `Aurora, IL 60505`) và ba cột `ActivityID1`, `ActivityID2`, `ActivityID3`.
3. `Invoice(InvoiceNumber PK, Date, PatronNumber)`.
4. `Booking(BookingID, ModelID, ModelLastName, ModelFirstName, ModelTypeID, TypeDescription, HourlyFee)`, PK ghép `(BookingID, ModelID)`: một lượt đặt thuê được nhiều người mẫu.
5. `Booking(BookingID PK, Date, ClientID FK)` và `Client(ClientID PK, Name, Phone, Email)`.
::::

::::deep[Lời giải luyện thêm 1: năm câu đố]
**Câu 1: đạt 2NF, chưa đạt 3NF.** Mọi ô nguyên tử, PK một cột nên không thể có phụ thuộc một phần. Nhưng `RegistrationID → VolunteerID → LastName, FirstName, StreetAddress, Phone, Email` là bắc cầu: thông tin người tình nguyện bị chép lại mỗi lần đăng ký, đúng như dòng lặp của 101. Còn chuỗi `Zip → City, State`.

Sửa: `Volunteer(VolunteerID PK, LastName, FirstName, StreetAddress, Zip, Phone, Email)`, `Registration(RegistrationID PK, RegistrationDate, VolunteerID FK)`. Tách tiếp `ZipCode(Zip, City, State)` hay không là cân nhắc: đúng 3NF thì tách, nhưng nhiều hệ thống giữ City/State vì mã bưu chính ngoài đời không ánh xạ sạch một-một với thành phố.

**Câu 2: chưa đạt 1NF.** Cột "City, State, Zip Code" chứa giá trị ghép (lọc theo bang phải cắt chuỗi). `ActivityID1..3` là **nhóm cột lặp**: đăng ký 4 hoạt động phải sửa schema, tìm "ai đăng ký hoạt động X" phải `OR` ba cột.

Sửa: tách `City`, `State`, `Zip` thành ba cột; đưa hoạt động ra `RegistrationActivity(RegistrationID, ActivityID, PRIMARY KEY (RegistrationID, ActivityID))`. Sau đó áp cách giải câu 1 để lên 3NF.

**Câu 3: đạt 3NF (và BCNF).** PK một cột, `Date` và `PatronNumber` chỉ phụ thuộc `InvoiceNumber`. `PatronNumber` là FK sang bảng khách; chỉ lưu mã, không chép tên khách nên không có bắc cầu.

**Câu 4: đạt 1NF, chưa đạt 2NF.** `ModelLastName`, `ModelFirstName`, `ModelTypeID` chỉ phụ thuộc `ModelID`, một phần PK ghép. Thêm nữa `ModelID → ModelTypeID → TypeDescription, HourlyFee` là bắc cầu, nên sửa xong 2NF vẫn chưa đạt 3NF. Sửa thẳng lên 3NF:

- `ModelType(ModelTypeID PK, TypeDescription, HourlyFee)`
- `Model(ModelID PK, LastName, FirstName, ModelTypeID FK)`
- `BookingModel(BookingID, ModelID, PRIMARY KEY (BookingID, ModelID))`, cộng `Booking(BookingID PK, ...)` cho thông tin của chính lượt đặt.

Điểm nghiệp vụ: nếu giá thuê chốt lúc đặt thì lưu `agreed_hourly_fee` trong `BookingModel`. Đó là ảnh chụp lịch sử, không vi phạm chuẩn (giống `unit_price` trong `order_item` ở mục gập 2NF).

**Câu 5: cả hai bảng đạt 3NF.** Đây là kết quả "đã tách đúng": thông tin khách ở `Client`, lượt đặt chỉ giữ `ClientID`. Đề cố ý kiểm tra xem bạn có nhận ra một thiết kế đã chuẩn, thay vì lúc nào cũng đi tìm lỗi.

**Tổng kết:** 2NF, chưa 1NF, 3NF, 1NF, 3NF. Hay nhầm ở câu 1: thấy dữ liệu lặp liền kết luận "chưa đạt 1NF". Lặp giữa các dòng là triệu chứng vi phạm 2NF/3NF; 1NF chỉ nói về giá trị trong từng ô và nhóm cột lặp.
::::

::::deep[Luyện thêm 2: năm bảng tự soạn, phủ cả BCNF và 4NF]
- **(a)** `course(course_id PK, title, tags)` với `tags = 'java,spring,backend'`.
- **(b)** `enrollment(student_id, course_id, enrolled_at, course_title)`, PK `(student_id, course_id)`.
- **(c)** `order(order_id PK, customer_id, customer_email, total)`.
- **(d)** `class_room(student, subject, teacher)`: mỗi giáo viên dạy một môn, PK `(student, subject)`.
- **(e)** `restaurant(restaurant, dish, delivery_area)`: món và khu vực giao độc lập, PK cả ba cột.
::::

::::deep[Lời giải luyện thêm 2: năm bảng tự soạn]
- **(a)** Chưa đạt **1NF**: `tags` chứa nhiều giá trị. Tách `course_tag(course_id, tag)`.
- **(b)** Đạt 1NF, **chưa đạt 2NF**: `course_title` chỉ phụ thuộc `course_id`, một phần khoá. Đưa về bảng `course`.
- **(c)** Đạt 2NF (PK một cột), **chưa đạt 3NF**: `order_id → customer_id → customer_email` là bắc cầu; email thuộc bảng `customer`. Ngoại lệ: nếu nghĩa là "email nhận hoá đơn của *đơn này*" thì đó là thuộc tính riêng của đơn, hợp lệ.
- **(d)** Đạt **3NF** nhưng **chưa đạt BCNF**: `teacher → subject` mà `teacher` không phải superkey. Tách `teacher_subject(teacher, subject)` + `student_teacher(student, teacher)`.
- **(e)** Đạt BCNF, **chưa đạt 4NF**: `restaurant ↠ dish` và `restaurant ↠ delivery_area` là hai phụ thuộc đa trị độc lập. Tách `restaurant_dish` và `restaurant_area`.
::::

## Ghi nhớ

- [ ] Kể được ba anomaly update, insert, delete trên một bảng gộp.
- [ ] Liệt kê phụ thuộc hàm rồi tách bảng theo từng vế trái.
- [ ] 1NF, 2NF, 3NF, BCNF mỗi cái một câu; ví dụ đạt 3NF mà chưa BCNF.
- [ ] Lặp giữa các dòng là lỗi 2NF/3NF, không phải 1NF; giá lúc mua là ảnh chụp.
- [ ] Tách 4NF khi hai tập độc lập, 5NF khi có quy tắc vòng; phi chuẩn hoá khi có số đo và một nguồn sự thật.
- [ ] Duyệt schema AI sinh bằng phụ thuộc hàm và truy vấn đối soát.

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

