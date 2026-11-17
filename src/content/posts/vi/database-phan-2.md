---
title: "Database (phần 2): Chuẩn hoá dữ liệu 1NF–5NF và bài tập hệ thống thư viện"
description: "Hiểu phụ thuộc hàm, các dạng chuẩn từ 1NF đến 5NF, khi nào nên phi chuẩn hoá, và tự thiết kế rồi truy vấn một database quản lý thư viện với 30 câu SQL."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [normalization, functional-dependency, normal-forms, denormalization, partial-unique-index, sargable]
---

[Phần 1](/posts/database) đã nói về bảng, quan hệ và cách viết truy vấn. Phần này trả lời câu hỏi khó hơn: **chia dữ liệu vào các bảng như thế nào cho đúng?** Chia sai thì cùng một thông tin nằm ở nhiều chỗ, sửa chỗ này quên chỗ kia, và có những dữ liệu không thể lưu nếu chưa có dữ liệu khác. Chuẩn hoá (normalization) là bộ quy tắc giúp tránh những lỗi đó. Nửa sau của bài là bài tập lớn: thiết kế và truy vấn database cho một thư viện.

Dialect: MySQL 8. Mọi câu SQL trong bài đã chạy thử trên MySQL 8.4.

## 1. Vì sao cần chuẩn hoá: ba loại anomaly

Xét một bảng "gộp tất cả" cho đơn hàng:

| order_id | customer_name | customer_phone | product_id | product_name | qty |
| --- | --- | --- | --- | --- | --- |
| 1 | Lan | 0901 | P1 | Keyboard | 1 |
| 1 | Lan | 0901 | P2 | Mouse | 2 |
| 2 | Lan | 0901 | P1 | Keyboard | 1 |

Ba vấn đề xuất hiện ngay:

- **Update anomaly:** Lan đổi số điện thoại thì phải sửa 3 dòng. Sót một dòng là dữ liệu mâu thuẫn.
- **Insert anomaly:** muốn thêm sản phẩm mới "Monitor" khi chưa ai mua thì không có `order_id` để điền.
- **Delete anomaly:** nếu Mouse chỉ xuất hiện trong đơn 1, xoá đơn 1 là mất luôn thông tin "có sản phẩm P2 tên Mouse". Tương tự, xoá hết đơn của một khách là mất luôn số điện thoại của khách đó.

Chuẩn hoá là quá trình tách bảng để **mỗi sự thật chỉ được lưu ở một chỗ**, giảm trùng lặp và giữ cho việc cập nhật an toàn.

### Khái niệm nền: phụ thuộc hàm

**Phụ thuộc hàm** (functional dependency) `A → B` nghĩa là: biết giá trị của A thì xác định được **duy nhất** giá trị của B. Ví dụ `product_id → product_name`, `zip_code → city`.

Thêm vài thuật ngữ:

- **Superkey:** tập cột xác định duy nhất một dòng.
- **Candidate key:** superkey tối thiểu (bỏ bớt cột nào cũng không còn là superkey). PK là một candidate key được chọn.
- **Thuộc tính khoá** (prime attribute): cột nằm trong một candidate key nào đó.

Mọi dạng chuẩn đều là quy tắc về việc *cái gì được phép xác định cái gì*.

```mermaid
flowchart LR
  N1["1NF<br/>giá trị nguyên tử"] --> N2["2NF<br/>không phụ thuộc<br/>một phần khoá"] --> N3["3NF<br/>không phụ thuộc<br/>bắc cầu"] --> BC["BCNF<br/>mọi định thức<br/>là candidate key"] --> N4["4NF<br/>không có phụ thuộc<br/>đa trị độc lập"] --> N5["5NF<br/>không còn<br/>phụ thuộc kết nối"]
```

Mỗi dạng chuẩn sau bao hàm dạng trước. Trong thực tế, đạt **3NF/BCNF** là đủ cho hầu hết hệ thống OLTP. 4NF và 5NF hiếm khi phải nghĩ tới, nhưng phỏng vấn senior đôi khi hỏi.

## 2. 1NF: mỗi ô một giá trị nguyên tử

**Định nghĩa:** bảng ở 1NF khi mỗi ô chứa **một giá trị duy nhất, không chia nhỏ được** (atomic), không có nhóm lặp (repeating group), và mỗi dòng xác định được bằng khoá.

Vi phạm, một người dùng có nhiều số điện thoại nhét vào một ô:

| user_id | name | phones |
| --- | --- | --- |
| 1 | Minh | 0901111111, 0902222222 |

Hoặc dạng "nhóm lặp" `phone1`, `phone2`, `phone3`, cũng là vi phạm tinh thần 1NF: người có 4 số thì sao? Tìm "ai có số 0902..." phải `OR` ba cột.

Sửa: tách ra bảng con.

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
Góc nhìn senior: "nguyên tử" là tương đối với **cách bạn truy vấn**. Một cột `address` dạng chuỗi là nguyên tử nếu bạn chỉ in ra nguyên văn, nhưng không nguyên tử nếu cần lọc theo tỉnh/thành. Cột `JSON` hay mảng của PostgreSQL vi phạm 1NF về hình thức, nhưng hợp lý khi dữ liệu chỉ đọc-ghi theo cả khối (ví dụ cấu hình UI). Đừng dùng khi cần ràng buộc, join hoặc tìm kiếm theo từng phần tử.
:::

## 3. 2NF: không phụ thuộc vào một phần của khoá

**Định nghĩa:** bảng ở 2NF khi đạt 1NF và **mọi cột không thuộc khoá phụ thuộc vào toàn bộ khoá chính**, không phải một phần. 2NF chỉ có ý nghĩa khi khoá gồm nhiều cột (composite key). Bảng có PK một cột mà đã đạt 1NF thì tự động đạt 2NF.

Ví dụ của mình: bảng chi tiết đơn hàng với PK `(order_id, product_id)`:

| order_id | product_id | qty | product_name | unit_price_now |
| --- | --- | --- | --- | --- |
| 10 | P1 | 1 | Keyboard | 1290000 |
| 11 | P1 | 3 | Keyboard | 1290000 |

- `qty` phụ thuộc vào **cả** `(order_id, product_id)`: đúng 2NF.
- `product_name` chỉ phụ thuộc `product_id`, tức là một phần khoá: **vi phạm 2NF**. Tên sản phẩm bị lặp trong mọi đơn.

Sửa: tách `product(product_id, product_name, unit_price)` riêng; `order_item` chỉ giữ `order_id, product_id, qty`.

Ví dụ trên slide cùng ý tưởng: bảng nhân viên có khoá ghép (mã nhân viên, mã phòng ban), vì mã nhân viên chỉ duy nhất trong một phòng. Tên nhân viên phụ thuộc cả khoá, còn tên phòng ban chỉ phụ thuộc mã phòng ban, nên phải tách bảng phòng ban ra.

:::pitfall[Giá lúc mua trong `order_item` không vi phạm 2NF]{level=mid}
**Giá tại thời điểm mua** (`unit_price` trong `order_item`) *không* vi phạm 2NF. Nó là một sự thật khác: "đơn 10 đã mua P1 với giá X". Nó phụ thuộc cả khoá, và phải lưu lại vì giá sản phẩm sẽ thay đổi. Phân biệt "dữ liệu trùng lặp" với "ảnh chụp lịch sử" là dấu hiệu của người hiểu nghiệp vụ.
:::

## 4. 3NF: không phụ thuộc bắc cầu

**Định nghĩa:** bảng ở 3NF khi đạt 2NF và **không có cột không khoá nào phụ thuộc bắc cầu vào khoá chính**, tức là không có chuỗi `PK → X → Y` trong đó X không phải khoá.

Ví dụ (cùng tinh thần với slide): bảng nhân viên lưu mã bưu chính, tỉnh và thành phố:

| emp_id | name | zip | city | province |
| --- | --- | --- | --- | --- |
| 1 | Hai | 700000 | Thu Duc | HCMC |
| 2 | Nga | 700000 | Thu Duc | HCMC |

`emp_id → zip` và `zip → city, province`. Vậy `city`, `province` phụ thuộc bắc cầu vào `emp_id` qua `zip`. Đổi tên một thành phố phải sửa mọi nhân viên ở đó.

Sửa: tách `zip_code(zip, city, province)`; `employee(emp_id, name, zip)`.

Mẹo nhớ kinh điển cho 3NF: *mỗi cột không khoá phải mô tả "the key, the whole key, and nothing but the key"*. "The key" là 1NF, "the whole key" là 2NF, "nothing but the key" là 3NF.

## 5. BCNF: phần slide chưa nói

**Định nghĩa:** với **mọi** phụ thuộc hàm không tầm thường `X → Y`, X phải là superkey. 3NF có một ngoại lệ (cho phép `X → Y` nếu Y là thuộc tính khoá). BCNF bỏ luôn ngoại lệ đó.

Ví dụ: bảng `(student, subject, teacher)` với quy tắc "mỗi giáo viên chỉ dạy một môn" và "mỗi sinh viên học mỗi môn với một giáo viên". Candidate key: `(student, subject)` và `(student, teacher)`. Có phụ thuộc `teacher → subject` nhưng `teacher` không phải superkey, nên bảng đạt 3NF (vì `subject` là thuộc tính khoá) mà **không đạt BCNF**. Hệ quả: thông tin "thầy X dạy môn Y" bị lặp theo mỗi sinh viên.

:::tradeoff[Dừng ở 3NF hay tách tiếp lên BCNF]{level=senior}
Bảng `(student, subject, teacher)` với quy tắc "mỗi giáo viên chỉ dạy một môn" (`teacher → subject`) đạt 3NF nhưng chưa đạt BCNF, nên "thầy X dạy môn Y" bị lặp theo mỗi sinh viên. Tách lên BCNF: `teacher_subject(teacher PK, subject)` và `student_teacher(student, teacher)`. Cái giá là ràng buộc "mỗi sinh viên chỉ một giáo viên cho mỗi môn" không còn kiểm tra được bằng một unique constraint đơn giản. Đó là lý do có lúc người ta dừng ở 3NF.
:::

## 6. 4NF: phụ thuộc đa trị

**Phụ thuộc đa trị** (multivalued dependency) `A ↠ B`: với mỗi giá trị A có một **tập** giá trị B, và tập đó **độc lập** với các cột còn lại. Bảng ở **4NF** khi đạt BCNF và không có phụ thuộc đa trị không tầm thường nào mà vế trái không phải superkey.

(Slide nói "4NF = đạt 3NF + không có phụ thuộc đa giá trị". Theo định nghĩa chính thức, điều kiện tiên quyết là BCNF. Cách slide diễn giải phụ thuộc đa trị cũng hơi rối: điểm mấu chốt là **hai tập giá trị độc lập với nhau** cùng gắn vào một khoá.)

Ví dụ của mình: một nhân viên có nhiều kỹ năng và biết nhiều ngoại ngữ, hai thứ không liên quan nhau:

| emp | skill | language |
| --- | --- | --- |
| Hai | Java | English |
| Hai | Java | Japanese |
| Hai | SQL | English |
| Hai | SQL | Japanese |

PK là cả ba cột nên đã đạt BCNF. Nhưng để không "nói dối" (kiểu Hai chỉ biết tiếng Nhật khi làm SQL), ta buộc phải lưu **tích Descartes** kỹ năng × ngôn ngữ. Thêm một kỹ năng là thêm N dòng. `emp ↠ skill` và `emp ↠ language` là hai phụ thuộc đa trị độc lập.

Sửa: `employee_skill(emp, skill)` và `employee_language(emp, language)`.

Ví dụ trên slide giống hệt cấu trúc này: sinh viên, khoá học và sở thích, trong đó khoá học và sở thích của một sinh viên độc lập với nhau, nên tách thành hai bảng.

Trong thực tế, 4NF thường đã đạt "tự nhiên" nếu bạn mô hình hoá mỗi quan hệ n-n bằng một bảng trung gian riêng. Lỗi 4NF hay xuất hiện khi ai đó cố gộp hai bảng trung gian thành một.

## 7. 5NF: phụ thuộc kết nối

**Định nghĩa:** bảng ở **5NF** (Project-Join Normal Form) khi đạt 4NF và mọi **phụ thuộc kết nối** (join dependency) đều được suy ra từ candidate key. Nói dễ hiểu: nếu tách bảng thành các bảng nhỏ hơn rồi join lại mà **ra đúng bảng ban đầu (không mất, không thừa dòng)**, và việc tách đó không suy ra từ khoá, thì bảng chưa ở 5NF. Ngược lại, bảng ở 5NF khi không thể tách thêm mà không mất thông tin.

Ví dụ của mình: đại lý bán sản phẩm của hãng, với quy tắc nghiệp vụ "**nếu** đại lý A đại diện cho hãng C, **và** A bán loại sản phẩm P, **và** hãng C sản xuất P, **thì** A bán P của C".

| agent | company | product |
| --- | --- | --- |
| A1 | Sony | TV |
| A1 | Sony | Camera |
| A1 | Canon | Camera |

Với quy tắc này, bảng 3 cột là kết quả join của ba bảng 2 cột: `agent_company`, `agent_product`, `company_product`. Lưu dạng 3 cột thì mỗi khi A1 nhận thêm hãng mới phải tự suy và chèn mọi tổ hợp, rất dễ sai. Lưu dạng 3 bảng thì mỗi sự thật được ghi đúng một lần.

:::pitfall[Tách bảng ba cột theo 5NF khi không có quy tắc vòng sẽ sinh dòng giả]{level=senior}
Bảng `(agent, company, product)` chỉ tách được thành ba bảng hai cột `agent_company`, `agent_product`, `company_product` khi có quy tắc vòng "A đại diện C, A bán P, C sản xuất P thì A bán P của C". Nếu không có quy tắc đó (A1 chỉ bán *một số* tổ hợp cụ thể), tách ra ba bảng rồi join lại sẽ sinh ra dòng giả (spurious tuples). Khi đó bảng 3 cột đã ở 5NF và **không được** tách. 5NF phụ thuộc vào **quy tắc nghiệp vụ**, không nhìn dữ liệu mà biết được.
:::

Ví dụ trên slide (môn học, giáo viên, kỳ học, trong đó cần cả ba mới thành một sự thật hợp lệ) minh hoạ trường hợp này: khoá là cả ba cột, và câu hỏi "kỳ sau thầy John chưa biết dạy môn nào thì lưu thế nào?" cho thấy sự thật "John dạy được môn X" và "John dạy kỳ 3" là những sự thật riêng, nên tách thành các bảng hai cột tương ứng.

## 8. Phi chuẩn hoá: khi nào phá luật

:::tradeoff[Chuẩn hoá hay phi chuẩn hoá]{level=senior}
Chuẩn hoá tối ưu cho **ghi đúng**. Đọc thì có thể phải join nhiều bảng. Hệ thống thật thường cố ý **phi chuẩn hoá** (denormalize) một số chỗ:

| Kỹ thuật | Ví dụ | Cái giá |
| --- | --- | --- |
| Cột đếm/tổng lưu sẵn | `post.comment_count` | Phải cập nhật đồng bộ; ghi đồng thời dễ sai (cần `UPDATE ... SET c = c + 1` nguyên tử) |
| Sao chép cột để tránh join | `order.customer_name` | Có thể lệch khi khách đổi tên. Chấp nhận được nếu nghĩa là "tên lúc đặt hàng" |
| Materialized view / bảng báo cáo | Doanh thu theo ngày | Dữ liệu trễ; cần job làm mới |
| Read model riêng (CQRS), search index | Đẩy sang Elasticsearch | Eventual consistency, cần đồng bộ qua outbox/CDC |
| Star schema cho OLAP | Bảng fact + dimension | Không dùng cho OLTP |

Nguyên tắc của mình:

1. **Thiết kế chuẩn hoá trước (3NF/BCNF)**, chỉ phi chuẩn hoá khi có số đo cụ thể: query nào chậm, chậm bao nhiêu, ở tải bao nhiêu.
2. Mọi bản sao phải có **một nguồn sự thật** (source of truth) và một cơ chế đồng bộ rõ ràng (trigger, cùng transaction, event).
3. Ghi lại lý do trong migration hoặc ADR, để người sau không "sửa lại cho chuẩn" rồi làm hỏng hiệu năng.
:::

## Bài tập

### Bài 1: Bảng này đạt dạng chuẩn nào?

Slide có năm câu đố dạng "bảng này ở chuẩn nào?" bằng hình ảnh. Mình tự soạn năm bảng tương tự để luyện.

**(a)** `course(course_id PK, title, tags)` với `tags = 'java,spring,backend'`.

<details><summary>Đáp án</summary>

Chưa đạt **1NF**: `tags` chứa nhiều giá trị. Tách thành `course_tag(course_id, tag)`.
</details>

**(b)** `enrollment(student_id, course_id, enrolled_at, course_title)`, PK `(student_id, course_id)`.

<details><summary>Đáp án</summary>

Đạt 1NF, **chưa đạt 2NF**: `course_title` chỉ phụ thuộc `course_id`, một phần của khoá. Đưa `course_title` về bảng `course`.
</details>

**(c)** `order(order_id PK, customer_id, customer_email, total)`.

<details><summary>Đáp án</summary>

Đạt 2NF (PK một cột), **chưa đạt 3NF**: `order_id → customer_id → customer_email` là phụ thuộc bắc cầu. Email thuộc về bảng `customer`. Ngoại lệ: nếu nghĩa là "email nhận hoá đơn của *đơn này*" thì đó là một thuộc tính riêng của đơn, hợp lệ.
</details>

**(d)** `class_room(student, subject, teacher)` với quy tắc mỗi giáo viên chỉ dạy một môn, PK `(student, subject)`.

<details><summary>Đáp án</summary>

Đạt **3NF** nhưng **chưa đạt BCNF**: `teacher → subject` trong khi `teacher` không phải superkey. Tách `teacher_subject(teacher, subject)` + `student_teacher(student, teacher)`.
</details>

**(e)** `restaurant(restaurant, dish, delivery_area)`, món ăn và khu vực giao hàng của một nhà hàng độc lập với nhau, PK là cả ba cột.

<details><summary>Đáp án</summary>

Đạt BCNF, **chưa đạt 4NF**: `restaurant ↠ dish` và `restaurant ↠ delivery_area` là hai phụ thuộc đa trị độc lập. Tách `restaurant_dish` và `restaurant_area`.
</details>

### Bài 2: Hệ thống quản lý thư viện

**Đề (diễn giải lại):** thư viện quản lý **thành viên**, **nhân viên**, **nhà xuất bản**, **sách** và **phiếu mượn**. Quy tắc:

- Một thành viên mượn được nhiều sách. Tại một thời điểm, một cuốn sách chỉ nằm trong tay một thành viên.
- Mỗi lần mượn tạo một phiếu mượn. Mỗi phiếu do đúng một nhân viên lập; một nhân viên lập nhiều phiếu.
- Một nhà xuất bản in nhiều sách; mỗi sách thuộc đúng một nhà xuất bản.

Thuộc tính và ràng buộc chính:

- Thành viên: mã thẻ (chuỗi ≤ 5 ký tự, khoá), họ, tên (≤ 15), địa chỉ (≤ 50), ngày sinh, giới tính (chỉ `M`/`F`), số điện thoại (≤ 15); tất cả bắt buộc.
- Nhân viên: mã tự tăng, họ, tên, ngày sinh (bắt buộc), ngày vào làm.
- Sách: mã (≤ 5 ký tự), thể loại (một trong: novel, historical, for kids, poems, crime story, science fiction, science), giá (decimal 3 chữ số thập phân), tiêu đề (bắt buộc).
- Nhà xuất bản: mã tự tăng, tên, thành phố (≤ 50), điện thoại (≤ 15); bắt buộc.
- Phiếu mượn: số phiếu tự tăng, ngày mượn, hạn trả (ngày mượn phải trước hạn trả), tiền phạt (decimal 3 chữ số thập phân, không âm, mặc định 0).

#### Phân tích và sửa đề trước khi code

Đây là bước người làm senior nên làm với mọi yêu cầu: **đọc kỹ xem mô hình có trả lời được các câu hỏi nghiệp vụ không**.

1. **Thiếu ngày trả thực tế.** Đề hỏi "sách đã mượn nhưng chưa trả", "phiếu không bị trễ hạn", nhưng không có cột nào cho biết sách đã trả hay chưa. Mình thêm `returned_at DATETIME NULL` (NULL = chưa trả).

:::til[MySQL không có partial index: giả lập bằng generated column + UNIQUE]{level=mid}
**"Một cuốn sách chỉ được mượn bởi một thành viên".** Lời giải gốc cài bằng `UNIQUE(book_id)` trên phiếu mượn. Như vậy mỗi cuốn sách **cả đời chỉ được mượn một lần**, không hợp lý. Ý đúng là "tại một thời điểm chỉ có một phiếu *đang mở*". MySQL không có partial index, nên mình dùng generated column + unique: cột `open_book_id` bằng `book_id` khi chưa trả, `NULL` khi đã trả. MySQL cho phép nhiều NULL trong unique index, nên chỉ phiếu đang mở bị kiểm tra. PostgreSQL viết gọn hơn: `CREATE UNIQUE INDEX ... ON loan(book_id) WHERE returned_at IS NULL`.
:::

3. Quan hệ "Book 1-1 Book_Invoice" trong lời giải gốc vì thế phải sửa thành **Book 1-n Loan** (theo thời gian), với tối đa một phiếu mở.
4. Ngày mượn, hạn trả nên `NOT NULL`. Lời giải gốc để nullable, và thiếu `CHECK (penalty >= 0)` dù đề yêu cầu.
5. Thể loại sách: `CHECK ... IN (...)` chạy được (MySQL ≥ 8.0.16). Nếu thể loại thay đổi thường xuyên, bảng tra cứu `book_type` + FK sẽ tốt hơn vì thêm thể loại không cần `ALTER TABLE`.

#### ERD

```mermaid
erDiagram
  MEMBER    ||--o{ LOAN : borrows
  EMPLOYEE  ||--o{ LOAN : issues
  BOOK      ||--o{ LOAN : "is lent in"
  PUBLISHER ||--o{ BOOK : publishes
  MEMBER {
    string card_no PK
    string surname
    string given_name
    string address
    date birth_date
    char gender
    string phone
  }
  EMPLOYEE {
    int emp_id PK
    string surname
    string given_name
    date birth_date
    datetime hired_at
  }
  PUBLISHER {
    int pub_id PK
    string name
    string city
    string phone
  }
  BOOK {
    string book_id PK
    string type
    decimal price
    string title
    int pub_id FK
  }
  LOAN {
    int invoice_no PK
    string card_no FK
    int emp_id FK
    string book_id FK
    datetime date_out
    datetime due_date
    datetime returned_at
    decimal penalty
  }
```

#### Tạo bảng

```sql
CREATE TABLE member (
  card_no    VARCHAR(5)  PRIMARY KEY,
  surname    VARCHAR(15) NOT NULL,
  given_name VARCHAR(15) NOT NULL,
  address    VARCHAR(50) NOT NULL,
  birth_date DATE        NOT NULL,
  gender     CHAR(1)     NOT NULL CHECK (gender IN ('M', 'F')),
  phone      VARCHAR(15) NOT NULL
);

CREATE TABLE employee (
  emp_id     INT AUTO_INCREMENT PRIMARY KEY,
  surname    VARCHAR(15) NOT NULL,
  given_name VARCHAR(15) NOT NULL,
  birth_date DATE        NOT NULL,
  hired_at   DATETIME
);

CREATE TABLE publisher (
  pub_id INT AUTO_INCREMENT PRIMARY KEY,
  name   VARCHAR(50) NOT NULL,
  city   VARCHAR(50) NOT NULL,
  phone  VARCHAR(15) NOT NULL
);

CREATE TABLE book (
  book_id VARCHAR(5)    PRIMARY KEY,
  type    VARCHAR(20)   NOT NULL CHECK (type IN ('novel', 'historical', 'for kids', 'poems',
                                                 'crime story', 'science fiction', 'science')),
  price   DECIMAL(10,3) NOT NULL CHECK (price >= 0),
  title   VARCHAR(255)  NOT NULL,
  pub_id  INT           NOT NULL,
  CONSTRAINT fk_book_publisher FOREIGN KEY (pub_id) REFERENCES publisher(pub_id)
);

CREATE TABLE loan (
  invoice_no   INT AUTO_INCREMENT PRIMARY KEY,
  card_no      VARCHAR(5)    NOT NULL,
  emp_id       INT           NOT NULL,
  book_id      VARCHAR(5)    NOT NULL,
  date_out     DATETIME      NOT NULL,
  due_date     DATETIME      NOT NULL,
  returned_at  DATETIME      NULL,
  penalty      DECIMAL(10,3) NOT NULL DEFAULT 0 CHECK (penalty >= 0),
  -- chỉ có giá trị khi phiếu còn mở -> unique chỉ áp lên phiếu đang mở
  open_book_id VARCHAR(5) AS (CASE WHEN returned_at IS NULL THEN book_id END) STORED,
  CONSTRAINT chk_loan_dates CHECK (date_out < due_date),
  CONSTRAINT uq_loan_one_open_per_book UNIQUE (open_book_id),
  CONSTRAINT fk_loan_member   FOREIGN KEY (card_no) REFERENCES member(card_no),
  CONSTRAINT fk_loan_employee FOREIGN KEY (emp_id)  REFERENCES employee(emp_id),
  CONSTRAINT fk_loan_book     FOREIGN KEY (book_id) REFERENCES book(book_id),
  KEY idx_loan_card (card_no),
  KEY idx_loan_book (book_id),
  KEY idx_loan_emp_date (emp_id, date_out)
);
```

:::pitfall[Check-then-insert ở tầng ứng dụng không chặn được hai lượt mượn đồng thời]{level=mid}
Bảng `loan` có unique index `uq_loan_one_open_per_book` để mỗi cuốn sách chỉ có một phiếu mượn đang mở. Thử cho mượn một cuốn đang có người giữ sẽ bị chặn ngay ở tầng database:

```text
ERROR 1062 (23000): Duplicate entry 'B0001' for key 'loan.uq_loan_one_open_per_book'
```

Ràng buộc này quan trọng hơn mọi `if` trong code Java. Hai thủ thư cùng bấm "cho mượn" cùng lúc, check-then-insert ở tầng ứng dụng sẽ lọt, còn unique index thì không (xem race condition ở [phần 3](/posts/database-phan-3)).
:::

#### Dữ liệu mẫu

Ngày mượn tính tương đối theo `NOW()` để kết quả "quá hạn", "hôm nay" luôn có ý nghĩa bất kể bạn chạy lúc nào.

```sql
INSERT INTO member VALUES
 ('M0001', 'Vu',   'Minh Anh',  '12 Hang Bai, Hanoi',  '1996-02-14', 'F', '0901000001'),
 ('M0002', 'Dang', 'Quoc Bao',  '45 Le Loi, Hue',      '1991-08-30', 'M', '0901000002'),
 ('M0003', 'Ngo',  'Thanh Tam', '7 Tran Phu, Da Nang', '2000-12-01', 'M', '0901000003'),
 ('M0004', 'Ly',   'Thu Ha',    '88 Nguyen Hue, HCMC', '1989-05-19', 'F', '0901000004');

INSERT INTO employee (surname, given_name, birth_date, hired_at) VALUES
 ('Bui', 'Duc Long', '1990-03-03', '2023-01-09 08:00:00'),
 ('Mai', 'Ngoc Lan', '1995-10-21', '2024-06-01 08:00:00'),
 ('Cao', 'Van Khoa', '1987-07-07', '2022-02-14 08:00:00');

INSERT INTO publisher (name, city, phone) VALUES
 ('Red River Books',   'Hanoi',            '0241000001'),
 ('Southern Press',    'Ho Chi Minh City', '0281000002'),
 ('Central Coast Pub', 'Da Nang',          '0236100003'),
 ('Tiny Shelf',        'Hanoi',            '0241000004');

INSERT INTO book VALUES
 ('B0001', 'novel',           21.500, 'The Quiet Harbor',       1),
 ('B0002', 'historical',      18.000, 'Dynasties of the Delta', 2),
 ('B0003', 'crime story',     24.900, 'The Last Alibi',         1),
 ('B0004', 'crime story',     19.750, 'Cold Ledger',            3),
 ('B0005', 'science fiction', 27.000, 'Orbit of Glass',         2),
 ('B0006', 'for kids',         8.500, 'Little Lantern',         4),
 ('B0007', 'science',         32.000, 'How Engines Think',      1),
 ('B0008', 'poems',           12.250, 'Monsoon Lines',          3),
 ('B0009', 'novel',           16.000, 'Paper Kites',            1);

INSERT INTO loan (card_no, emp_id, book_id, date_out, due_date, returned_at) VALUES
 ('M0001', 1, 'B0003', NOW() - INTERVAL 60 DAY, NOW() - INTERVAL 46 DAY, NOW() - INTERVAL 50 DAY), -- trả đúng hạn
 ('M0001', 2, 'B0004', NOW() - INTERVAL 40 DAY, NOW() - INTERVAL 26 DAY, NOW() - INTERVAL 20 DAY), -- trả trễ
 ('M0001', 1, 'B0001', NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 6 DAY,  NULL),                    -- quá hạn 6 ngày
 ('M0002', 3, 'B0005', NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 16 DAY, NULL),                    -- quá hạn 16 ngày
 ('M0002', 1, 'B0002', NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 4 DAY,  NULL),                    -- đang mượn, chưa tới hạn
 ('M0003', 2, 'B0003', NOW() - INTERVAL 1 HOUR, NOW() + INTERVAL 14 DAY, NULL),                    -- mượn hôm nay
 ('M0003', 2, 'B0006', NOW() - INTERVAL 2 HOUR, NOW() + INTERVAL 14 DAY, NULL);                    -- mượn hôm nay
```

#### 30 câu truy vấn

Đề gốc có 30 yêu cầu, nhưng đáp án chỉ có cho 15 câu đầu, và câu 15 trong đáp án lọc nhầm mã thành viên (đề hỏi M0002, đáp án dùng M0001). Dưới đây là lời giải của mình cho cả 30 câu.

**1. Toàn bộ thông tin sách.**

```sql
SELECT * FROM book;
```

Trong code thật nên liệt kê cột thay vì `*`: tránh kéo cột thừa qua mạng, và thêm cột mới vào bảng không làm vỡ mapping.

**2. Tên và địa chỉ của các thành viên nam.**

```sql
SELECT CONCAT(surname, ' ', given_name) AS full_name, address
FROM member
WHERE gender = 'M';
```

**3. Tổng giá của tất cả sách.**

```sql
SELECT SUM(price) AS total_price FROM book;
```

**4. Tên và ngày sinh nhân viên, sắp theo ngày sinh tăng dần.**

```sql
SELECT surname, given_name, birth_date
FROM employee
ORDER BY birth_date ASC;
```

**5. Tên và giá sách loại `novel`, giá từ cao xuống thấp.**

```sql
SELECT title, price
FROM book
WHERE type = 'novel'
ORDER BY price DESC;
```

**6. Số nhà xuất bản trong hệ thống.**

```sql
SELECT COUNT(*) AS publisher_count FROM publisher;
```

**7. Tên sách và hạn trả của những phiếu đang quá hạn.**

```sql
SELECT b.title, l.due_date
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.returned_at IS NULL
  AND l.due_date < NOW();
```

Không có `returned_at IS NULL` thì sách đã trả từ lâu vẫn bị tính là quá hạn. Đây chính là lỗi của đáp án gốc, vì mô hình gốc không có cột ngày trả.

**8. Số sách theo từng thể loại.**

```sql
SELECT type, COUNT(*) AS book_count
FROM book
GROUP BY type
ORDER BY book_count DESC;
```

**9. Mọi thông tin sách mà thành viên M0001 đã mượn.**

```sql
SELECT DISTINCT b.*
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.card_no = 'M0001';
```

`DISTINCT` vì một người có thể mượn cùng một cuốn nhiều lần. Dạng `WHERE b.book_id IN (SELECT book_id FROM loan WHERE card_no = 'M0001')` cũng đúng và tự loại trùng.

**10. Đặt giá mọi sách `historical` thành 25.99.**

```sql
UPDATE book SET price = 25.990 WHERE type = 'historical';
```

**11. Xoá các sách có giá dưới 10.**

```sql
DELETE FROM book
WHERE price < 10
  AND NOT EXISTS (SELECT 1 FROM loan l WHERE l.book_id = book.book_id);
```

:::tradeoff[Xoá dòng đã có lịch sử: bỏ qua, xoá lịch sử hay soft delete]{level=mid}
`DELETE FROM book WHERE price < 10` trơn sẽ **lỗi FK** nếu cuốn đó từng có phiếu mượn (ở dữ liệu mẫu, "Little Lantern" giá 8.5 đang được mượn). Có ba lựa chọn: bỏ qua sách có lịch sử (như trên), xoá lịch sử mượn trước (mất dữ liệu kiểm toán, không nên), hoặc soft delete (`is_active = 0`). Với thư viện, mình chọn soft delete. Câu hỏi đúng cần hỏi lại người ra yêu cầu là "xoá" nghĩa là gì.
:::

**12. Tên sách và ngày mượn của sách thể loại `science fiction`.**

```sql
SELECT b.title, l.date_out
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE b.type = 'science fiction';
```

**13. Giá trung bình của tất cả sách.**

```sql
SELECT ROUND(AVG(price), 3) AS avg_price FROM book;
```

**14. Tên sách và tên NXB của sách có tiêu đề bắt đầu bằng "The".**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.title LIKE 'The%';
```

:::pitfall[`LIKE` không phân biệt hoa thường trên MySQL 8 nhưng có trên PostgreSQL]{level=junior}
Collation mặc định của MySQL 8 (`utf8mb4_0900_ai_ci`) không phân biệt hoa thường, nên `'the%'` cũng khớp. PostgreSQL phân biệt, phải dùng `ILIKE` hoặc `lower()`.
:::

**15. Tên sách và ngày mượn mà thành viên M0002 đã mượn, với sách giá trên 20.**

```sql
SELECT b.title, l.date_out
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.card_no = 'M0002'
  AND b.price > 20;
```

**16. Sách và tên NXB, chỉ những sách có ít nhất một phiếu mượn.**

```sql
SELECT b.book_id, b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM loan l WHERE l.book_id = b.book_id);
```

:::tradeoff[`EXISTS` hay `JOIN` để lọc "có ít nhất một"]{level=mid}
`EXISTS` là **semi-join**: dừng ở phiếu đầu tiên tìm thấy và không nhân dòng. `JOIN loan` thì sách mượn 2 lần xuất hiện 2 lần, phải thêm `DISTINCT`.
:::

**17. Số sách mỗi NXB đã xuất bản.**

```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS book_count
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

`LEFT JOIN` để NXB chưa có sách nào vẫn hiện với số 0.

**18. Tên sách và NXB của sách có giá cao hơn giá trung bình.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

Subquery không tương quan (non-correlated) chỉ chạy một lần.

**19. Mọi thành viên và số lần mượn sách của họ.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(l.invoice_no) AS loan_count
FROM member m
LEFT JOIN loan l ON l.card_no = m.card_no
GROUP BY m.card_no, m.surname, m.given_name;
```

M0004 chưa mượn lần nào, hiện với số 0.

**20. Tên sách và NXB của sách đắt nhất và rẻ nhất.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price = (SELECT MAX(price) FROM book)
   OR b.price = (SELECT MIN(price) FROM book);
```

:::pitfall[`ORDER BY ... LIMIT 1` bỏ sót các dòng đồng hạng]{level=junior}
Lọc `WHERE price = (SELECT MAX(price) FROM book) OR price = (SELECT MIN(price) FROM book)` trả về **mọi** cuốn đồng hạng. `ORDER BY price DESC LIMIT 1` chỉ lấy một cuốn, có thể bỏ sót.
:::

**21. Tổng số sách các NXB đã xuất bản.**

Đề hơi mơ hồ. Nếu chỉ cần một con số thì `SELECT COUNT(*) FROM book;`. Mình hiểu là "số sách mỗi NXB kèm dòng tổng":

```sql
SELECT COALESCE(p.name, 'TOTAL') AS publisher, COUNT(*) AS book_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
GROUP BY p.name WITH ROLLUP;
```

:::til[`WITH ROLLUP` thêm dòng tổng, `GROUPING()` phân biệt nó với NULL thật]{level=mid}
`WITH ROLLUP` thêm dòng tổng cộng (cột nhóm bằng NULL). PostgreSQL viết `GROUP BY ROLLUP (p.name)`. Lưu ý `COALESCE` sẽ nhầm nếu cột nhóm vốn có NULL thật; khi đó dùng hàm `GROUPING(p.name)` để phân biệt.
:::

**22. Sách và NXB của sách có ít nhất một phiếu mượn được trả đúng hạn.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM loan l
  WHERE l.book_id = b.book_id
    AND l.returned_at IS NOT NULL
    AND l.returned_at <= l.due_date
);
```

"Không trễ hạn" cần định nghĩa rõ: mình hiểu là *đã trả* và *trả trước hạn*. Phiếu đang mở mà chưa tới hạn thì chưa thể kết luận.

**23. Thành viên đã từng mượn sách và số lần mượn, sắp giảm dần.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(*) AS loan_count
FROM member m
JOIN loan l ON l.card_no = m.card_no
GROUP BY m.card_no, m.surname, m.given_name
ORDER BY loan_count DESC;
```

Khác câu 19: dùng `INNER JOIN` vì chỉ lấy người *đã* mượn.

**24. Số sách mỗi NXB, chỉ giữ NXB có từ 2 sách trở lên.**

```sql
SELECT p.pub_id, p.name, COUNT(*) AS book_count
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**25. Thành viên đã mượn sách `crime story` ít nhất hai lần.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(*) AS crime_loans
FROM member m
JOIN loan l ON l.card_no = m.card_no
JOIN book b ON b.book_id = l.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.surname, m.given_name
HAVING COUNT(*) >= 2;
```

Lọc thể loại ở `WHERE` (trước khi gom), ngưỡng số lượng ở `HAVING` (sau khi gom). Nếu cần "hai cuốn *khác nhau*" thì dùng `COUNT(DISTINCT l.book_id)`.

**26. Sách đang mượn chưa trả, ngày mượn và số ngày quá hạn.**

```sql
SELECT b.title, l.date_out,
       GREATEST(DATEDIFF(CURRENT_DATE, l.due_date), 0) AS days_overdue
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.returned_at IS NULL;
```

`DATEDIFF(a, b)` trong MySQL trả về `a - b` tính theo ngày. `GREATEST(..., 0)` để sách chưa tới hạn hiện 0 thay vì số âm. PostgreSQL: `GREATEST(CURRENT_DATE - l.due_date::date, 0)`.

**27. Tên sách và NXB của sách chưa trả, quá hạn hơn 7 ngày.**

```sql
SELECT b.title, p.name AS publisher,
       DATEDIFF(CURRENT_DATE, l.due_date) AS days_overdue
FROM loan l
JOIN book b      ON b.book_id = l.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE l.returned_at IS NULL
  AND l.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Bọc cột trong hàm làm điều kiện không dùng được index]{level=mid}
Viết điều kiện dạng `due_date < <hằng số>` thay vì `DATEDIFF(...) > 7`. Bọc cột trong hàm sẽ không dùng được index trên `due_date` (điều kiện không còn **sargable**), còn so cột trơn với một hằng số tính sẵn thì dùng được.
:::

**28. Hôm nay mỗi nhân viên lập bao nhiêu phiếu.**

```sql
SELECT e.emp_id, e.surname, e.given_name, COUNT(l.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN loan l
       ON l.emp_id = e.emp_id
      AND l.date_out >= CURRENT_DATE
      AND l.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.surname, e.given_name;
```

:::pitfall[Đếm theo "hôm nay": điều kiện trong `ON`, khoảng nửa mở và timezone]{level=mid}
Khi đếm số phiếu mỗi nhân viên lập "hôm nay" bằng `employee LEFT JOIN loan`, có ba điểm dễ sai:

- Điều kiện ngày nằm trong `ON` (không phải `WHERE`) để nhân viên không lập phiếu nào vẫn hiện số 0.
- Dùng khoảng nửa mở `[hôm nay, ngày mai)` thay vì `DATE(date_out) = CURRENT_DATE`, để index `(emp_id, date_out)` dùng được.
- "Hôm nay" theo timezone nào? `CURRENT_DATE` lấy timezone của session MySQL. Nếu server chạy UTC mà thư viện ở Việt Nam (UTC+7) thì 0h–7h sáng bị tính nhầm sang ngày hôm trước. Nên tính mốc ngày ở ứng dụng theo timezone nghiệp vụ rồi truyền vào làm tham số.
:::

**29. Sách có ít nhất một phiếu mượn và thuộc NXB ở Hà Nội, kèm số lần được mượn.**

```sql
SELECT b.title, COUNT(*) AS loan_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
JOIN loan l      ON l.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**30. Sách có giá thấp hơn giá trung bình toàn bộ và thuộc NXB ở Hà Nội.**

```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

"Giá trung bình của tất cả sách" là trung bình toàn bảng, không phải trung bình của sách Hà Nội, nên subquery không lọc theo thành phố. Nếu đề muốn trung bình của riêng sách Hà Nội thì subquery cũng phải join và lọc theo `city`. Lại là một chỗ cần hỏi lại yêu cầu.

## Câu hỏi phỏng vấn

### Junior

:::interview[Chuẩn hoá dữ liệu là gì và để làm gì?]{level=junior}
Là quá trình tổ chức bảng sao cho mỗi sự thật được lưu một lần, dựa trên phụ thuộc hàm. Mục tiêu: giảm dư thừa và tránh update/insert/delete anomaly, tức là dữ liệu không bị mâu thuẫn khi thay đổi.
:::

:::interview[Phát biểu 1NF, 2NF, 3NF trong một câu mỗi cái.]{level=junior}
1NF: mỗi ô một giá trị nguyên tử, không nhóm lặp. 2NF: đạt 1NF và cột không khoá phụ thuộc vào *toàn bộ* khoá, không phải một phần. 3NF: đạt 2NF và cột không khoá không phụ thuộc bắc cầu qua một cột không khoá khác.
:::

:::interview[Bảng có PK một cột thì có thể vi phạm 2NF không?]{level=junior}
Không. Phụ thuộc một phần chỉ xảy ra khi khoá có từ hai cột trở lên. Bảng PK một cột đạt 1NF thì tự động đạt 2NF, nhưng vẫn có thể vi phạm 3NF.
:::

:::interview[Lưu danh sách tag dạng "a,b,c" trong một cột có vấn đề gì?]{level=junior}
Vi phạm 1NF. Không thể đặt FK hay unique trên từng tag, tìm theo tag phải `LIKE '%b%'` (không dùng được index, còn khớp nhầm "bb"), thêm/xoá một tag phải parse chuỗi. Nên tách thành bảng `item_tag(item_id, tag)`.
:::

### Mid

:::interview[3NF khác BCNF thế nào? Cho ví dụ.]{level=mid}
BCNF đòi hỏi mọi định thức (vế trái của phụ thuộc hàm) phải là superkey. 3NF cho phép ngoại lệ khi vế phải là thuộc tính khoá. Ví dụ `(student, subject, teacher)` với `teacher → subject`: đạt 3NF vì `subject` thuộc khoá `(student, subject)`, nhưng không đạt BCNF vì `teacher` không phải superkey.
:::

:::interview[Phụ thuộc đa trị là gì? Khi nào vi phạm 4NF?]{level=mid}
`A ↠ B` khi mỗi A gắn với một tập B độc lập với các cột còn lại. Vi phạm 4NF khi một bảng chứa hai tập độc lập cùng gắn vào một khoá (nhân viên × kỹ năng × ngôn ngữ), buộc phải lưu tích Descartes. Sửa bằng cách tách mỗi tập ra một bảng.
:::

:::interview[Lưu `unit_price` trong `order_item` có phải phi chuẩn hoá không?]{level=mid}
Không, nếu nghĩa là "giá tại thời điểm mua". Đó là một sự thật lịch sử phụ thuộc vào cả dòng đơn hàng, khác với giá hiện tại ở bảng `product`. Không lưu thì đổi giá sản phẩm sẽ làm sai mọi hoá đơn cũ.
:::

:::interview[Làm sao đảm bảo "một cuốn sách chỉ có một phiếu mượn đang mở" ở tầng database?]{level=mid}
PostgreSQL: partial unique index `UNIQUE (book_id) WHERE returned_at IS NULL`. MySQL: generated column bằng `book_id` khi chưa trả, NULL khi đã trả, rồi đặt unique trên cột đó (unique cho phép nhiều NULL). Kiểm tra trong code thôi thì không đủ vì race condition giữa hai request đồng thời.
:::

### Senior

:::interview[Khi nào bạn chủ động phi chuẩn hoá và làm sao giữ dữ liệu đúng?]{level=senior}
Khi có số đo cho thấy join/aggregate là nút thắt ở đường đọc nóng (ví dụ đếm comment trên mỗi lần tải feed). Bản sao phải có một nguồn sự thật và cơ chế đồng bộ rõ: cập nhật trong cùng transaction với tăng nguyên tử (`SET c = c + 1`), hoặc bất đồng bộ qua outbox/CDC nếu chấp nhận eventual consistency. Cần job đối soát định kỳ để sửa sai lệch, và ghi lại quyết định cho người sau.
:::

:::interview[5NF có ý nghĩa thực tế gì không?]{level=senior}
Hiếm. Nó chỉ xuất hiện khi có quy tắc nghiệp vụ dạng vòng (A–B, B–C, C–A cùng đúng thì A–B–C đúng). Ý nghĩa thực tế là: tách bảng ba chiều thành ba bảng hai chiều chỉ đúng nếu quy tắc đó tồn tại; nếu không, join lại sẽ sinh dòng giả. Quyết định phải dựa vào nghiệp vụ, không dựa vào dữ liệu mẫu.
:::

:::interview[Schema chuẩn hoá cho OLTP khác thế nào với schema cho báo cáo/OLAP?]{level=senior}
OLTP: nhiều ghi nhỏ, cần đúng, nên chuẩn hoá 3NF/BCNF, index phục vụ truy vấn điểm. OLAP: đọc quét lớn, ít ghi, nên dùng star/snowflake schema (bảng fact + dimension phi chuẩn hoá), thường lưu dạng cột (columnar) trong kho dữ liệu riêng, nạp qua ETL/CDC. Trộn hai loại tải trên một DB làm báo cáo nặng khoá/chiếm IO của giao dịch.
:::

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
| atomic | /əˈtɒmɪk/ | nguyên tử, không chia nhỏ | "A comma-separated list in one column is not atomic." |
| spurious tuple | /ˈspjʊəriəs ˈtjuːpl/ | dòng giả sinh ra khi join | "Splitting the table without the business rule would create spurious tuples on join." |
| source of truth | /sɔːs əv truːθ/ | nguồn dữ liệu gốc | "The orders table is the source of truth; the counter is just a cache." |
| generated column | /ˈdʒenəreɪtɪd ˈkɒləm/ | cột sinh tự động | "I used a generated column to emulate a partial unique index in MySQL." |
| sargable | /ˈsɑːɡəbl/ | điều kiện dùng được index | "Wrapping the column in DATE() makes the predicate non-sargable." |
| semi-join | /ˈsemi dʒɔɪn/ | phép nửa kết nối (EXISTS) | "EXISTS acts as a semi-join, so it doesn't duplicate rows." |
| ambiguous requirement | /æmˈbɪɡjuəs rɪˈkwaɪəmənt/ | yêu cầu mơ hồ | "The requirement was ambiguous, so I confirmed whether 'delete' meant hard or soft delete." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
