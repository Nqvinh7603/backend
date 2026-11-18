---
title: "Database: chuẩn hoá dữ liệu 1NF–5NF và phi chuẩn hoá"
description: "Hiểu phụ thuộc hàm, ba loại anomaly, các dạng chuẩn từ 1NF, 2NF, 3NF, BCNF đến 4NF, 5NF, và khi nào nên cố ý phi chuẩn hoá."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [normalization, functional-dependency, normal-forms, bcnf, denormalization]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · **3. Chuẩn hoá** · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

Bài này trả lời một câu hỏi khó hơn việc viết truy vấn: **chia dữ liệu vào các bảng như thế nào cho đúng?** Chia sai thì cùng một thông tin nằm ở nhiều chỗ, sửa chỗ này quên chỗ kia, và có những dữ liệu không thể lưu nếu chưa có dữ liệu khác. Chuẩn hoá (normalization) là bộ quy tắc giúp tránh những lỗi đó. Nên đọc trước [bảng, khoá chính](/posts/database) và [ERD, khoá ngoại](/posts/database-erd-join-group-by). Muốn luyện tay ngay sau bài này thì làm [bài tập hệ thống thư viện](/posts/database-bai-tap-thu-vien).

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

(Trên slide, trang mở đầu phần 3NF ghi nhầm tiêu đề thành "3NF (First normal form)"; đúng phải là *Third* normal form.)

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

:::pitfall[Ví dụ 4NF chỉ đúng khi hai tập giá trị độc lập, "mỗi khoá học ứng với một sở thích" là hiểu sai]{level=mid}
Slide 4NF dẫn dắt bằng câu "mỗi khoá học thì tương ứng với một sở thích", rồi hỏi "nếu sinh viên có nhiều sở thích thì sao?". Câu dẫn đó đi ngược ý của phụ thuộc đa trị: nếu khoá học và sở thích thật sự gắn với nhau (học Piano thì sở thích là Âm nhạc) thì `(student, course, hobby)` là một sự thật ba ngôi hợp lệ và **không** được tách. Bảng chỉ vi phạm 4NF khi `student ↠ course` và `student ↠ hobby` **độc lập**: tập khoá học của một sinh viên không nói gì về tập sở thích, nên bảng buộc phải lưu tích Descartes. Trước khi tách, hỏi: "giữa hai cột này có quy tắc nghiệp vụ nào không?".
:::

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

Ví dụ trên slide (môn học, giáo viên, kỳ học) tách bảng ba cột thành ba bảng hai cột nhưng **không nêu quy tắc vòng** làm cho phép tách đó không mất thông tin. Quy tắc cần có là: "nếu giáo viên dạy được môn X, **và** giáo viên dạy trong kỳ K, **và** môn X được mở trong kỳ K, **thì** giáo viên dạy môn X trong kỳ K". Có quy tắc này thì tách đúng; không có thì phải giữ bảng ba cột (xem khối cạm bẫy ngay trên). Với giả định đó, ví dụ minh hoạ trường hợp này: khoá là cả ba cột, và câu hỏi "kỳ sau thầy John chưa biết dạy môn nào thì lưu thế nào?" cho thấy sự thật "John dạy được môn X" và "John dạy kỳ 3" là những sự thật riêng, nên tách thành các bảng hai cột tương ứng.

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

Một ví dụ phi chuẩn hoá có chủ đích được làm trọn vẹn: `booking.total_amount` trong bài [Đặt vé máy bay: booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su). Tổng tiền tính được từ các dòng `booking_line` nhưng vẫn được lưu, vì đó là con số đã chốt lúc checkout và gửi sang cổng thanh toán. Bài đó áp đủ ba nguyên tắc trên: các dòng là nguồn sự thật, header được ghi trong cùng transaction và có CHECK, và một truy vấn đối soát định kỳ phải trả về 0 dòng.

Chuẩn hoá và phi chuẩn hoá được đặt vào cả quy trình thiết kế (access pattern, table template, khoá ngoại, JSON, view) ở bài [Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template), và áp dụng vào sáu bài toán thực tế ở [Case study data modeling](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).

## Bài tập

### Bài 1: Năm câu đố "bảng này ở dạng chuẩn nào?" trên slide

Slide cuối buổi chuẩn hoá có năm câu đố, mỗi câu là một bảng (dạng hình ảnh) và hỏi bảng đang ở dạng chuẩn nào. Mình chép lại cấu trúc từng bảng bằng lời, rồi giải. Cách làm chung: (1) mọi ô có nguyên tử không, có nhóm cột lặp không → 1NF; (2) PK có ghép không, có cột nào chỉ phụ thuộc một phần PK không → 2NF; (3) có chuỗi `PK → X → Y` với X không phải khoá không → 3NF.

**Câu 1.** Bảng đăng ký tình nguyện viên `Registration(RegistrationID PK, RegistrationDate, VolunteerID, LastName, FirstName, StreetAddress, City, State, Zip, Phone, Email)`. Dữ liệu mẫu có tình nguyện viên 101 (cùng họ tên, địa chỉ, điện thoại, email) xuất hiện ở hai lượt đăng ký khác nhau.

<details><summary>Đáp án</summary>

Đạt **2NF, chưa đạt 3NF**. Mọi ô đều nguyên tử và PK chỉ có một cột nên không thể có phụ thuộc một phần (đạt 2NF). Nhưng `RegistrationID → VolunteerID → LastName, FirstName, StreetAddress, Phone, Email` là phụ thuộc bắc cầu: thông tin của người tình nguyện bị chép lại ở mỗi lần họ đăng ký, đúng như dòng lặp của tình nguyện viên 101. Còn một chuỗi nữa: `Zip → City, State`.

Sửa: `Volunteer(VolunteerID PK, LastName, FirstName, StreetAddress, Zip, Phone, Email)`, `Registration(RegistrationID PK, RegistrationDate, VolunteerID FK)`. Có tách tiếp `ZipCode(Zip, City, State)` hay không là chuyện cân nhắc: đúng 3NF thì tách, nhưng nhiều hệ thống giữ City/State trong địa chỉ vì mã bưu chính ngoài đời không ánh xạ sạch sẽ một-một với thành phố.
</details>

**Câu 2.** Cũng bảng đăng ký, nhưng địa chỉ có một cột gộp "City, State, Zip Code" (ví dụ `Aurora, IL 60505`) và có ba cột `ActivityID1`, `ActivityID2`, `ActivityID3` cho các hoạt động người đó đăng ký.

<details><summary>Đáp án</summary>

**Chưa đạt 1NF.** Có hai lỗi: cột "City, State, Zip Code" chứa một giá trị ghép, không nguyên tử (muốn lọc theo bang phải cắt chuỗi); `ActivityID1..3` là **nhóm cột lặp** (repeating group), đăng ký 4 hoạt động là phải sửa schema, còn tìm "ai đăng ký hoạt động X" phải `OR` ba cột.

Sửa: tách `City`, `State`, `Zip` thành ba cột, và đưa hoạt động ra bảng con `RegistrationActivity(RegistrationID, ActivityID, PRIMARY KEY (RegistrationID, ActivityID))`. Sau đó áp tiếp cách giải của câu 1 để lên 3NF.
</details>

**Câu 3.** `Invoice(InvoiceNumber PK, Date, PatronNumber)`.

<details><summary>Đáp án</summary>

Đạt **3NF** (và cả BCNF). PK một cột, mọi cột không khoá (`Date`, `PatronNumber`) chỉ phụ thuộc vào `InvoiceNumber`, không có cột nào phụ thuộc cột không khoá khác. `PatronNumber` là FK trỏ sang bảng khách; chỉ lưu mã chứ không chép tên khách vào hoá đơn nên không có bắc cầu.
</details>

**Câu 4.** `Booking(BookingID, ModelID, ModelLastName, ModelFirstName, ModelTypeID, TypeDescription, HourlyFee)`, PK ghép `(BookingID, ModelID)`: một lượt đặt có thể thuê nhiều người mẫu.

<details><summary>Đáp án</summary>

Đạt **1NF, chưa đạt 2NF.** `ModelLastName`, `ModelFirstName`, `ModelTypeID` chỉ phụ thuộc `ModelID`, một phần của PK ghép (phụ thuộc một phần). Ngoài ra `ModelID → ModelTypeID → TypeDescription, HourlyFee` là bắc cầu, nên kể cả sửa xong 2NF vẫn chưa đạt 3NF.

Sửa thẳng lên 3NF:

- `ModelType(ModelTypeID PK, TypeDescription, HourlyFee)`
- `Model(ModelID PK, LastName, FirstName, ModelTypeID FK)`
- `BookingModel(BookingID, ModelID, PRIMARY KEY (BookingID, ModelID))`, cộng một bảng `Booking(BookingID PK, ...)` cho thông tin của chính lượt đặt.

Một điểm nghiệp vụ: nếu giá thuê được chốt tại thời điểm đặt thì nên lưu `agreed_hourly_fee` trong `BookingModel`. Đó là ảnh chụp lịch sử, không vi phạm chuẩn (giống `unit_price` trong `order_item` ở mục 3).
</details>

**Câu 5.** Hai bảng: `Booking(BookingID PK, Date, ClientID FK)` và `Client(ClientID PK, Name, Phone, Email)`.

<details><summary>Đáp án</summary>

Cả hai bảng đạt **3NF**. Đây chính là kết quả "đã tách đúng": thông tin khách nằm ở `Client`, lượt đặt chỉ giữ `ClientID`. Đề cố ý cho dạng hai bảng để kiểm tra xem người làm có nhận ra một thiết kế đã chuẩn hay không, thay vì lúc nào cũng đi tìm lỗi.
</details>

Tổng kết năm câu: 2NF, chưa 1NF, 3NF, 1NF, 3NF. Điểm hay nhầm là câu 1: thấy dữ liệu lặp liền kết luận "chưa đạt 1NF", trong khi lặp dữ liệu giữa các dòng là triệu chứng của vi phạm 2NF/3NF, còn 1NF chỉ nói về giá trị trong từng ô và nhóm cột lặp.

### Bài 2 (luyện thêm): năm bảng tự soạn, phủ cả BCNF và 4NF

Năm câu đố trên slide chỉ dừng ở 3NF. Năm bảng dưới đây mình tự soạn để luyện thêm các dạng chuẩn cao hơn.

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

:::interview[Bảng có các cột `phone1`, `phone2`, `phone3` (hoặc `ActivityID1..3`) vi phạm dạng chuẩn nào? Còn dữ liệu bị lặp giữa các dòng thì sao?]{level=junior}
Các cột đánh số là **nhóm cột lặp**, vi phạm 1NF: thêm phần tử thứ tư phải sửa schema, tìm theo giá trị phải `OR` nhiều cột. Sửa bằng bảng con `(owner_id, value)`. Còn dữ liệu lặp giữa các dòng (cùng tên, địa chỉ của một người xuất hiện ở nhiều dòng) không phải lỗi 1NF mà là triệu chứng của phụ thuộc một phần (2NF) hoặc bắc cầu (3NF): thông tin đó phụ thuộc vào một cột khác chứ không phải khoá, nên phải tách ra bảng riêng.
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

:::interview[Chuẩn hoá có làm hệ thống chậm đi không?]{level=mid}
Đường ghi thường nhanh hơn (sửa một chỗ, dòng nhỏ hơn, ít index hơn mỗi bảng). Đường đọc có thể cần thêm join, nhưng join theo khoá có index trên OLTP thường rẻ. Chậm thật chỉ xuất hiện ở các truy vấn tổng hợp lớn hoặc đường đọc rất nóng, và khi đó mới phi chuẩn hoá có chọn lọc, dựa trên số đo chứ không dựa trên phỏng đoán.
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

:::interview[Bảng production 50 triệu dòng đang vi phạm 3NF. Bạn tách bảng thế nào mà không downtime?]{level=senior}
Dùng mô hình **expand–contract** (parallel change) qua nhiều lần deploy: (1) tạo bảng mới, chưa ai đọc; (2) code ghi song song vào cả cột cũ và bảng mới; (3) backfill dữ liệu cũ theo lô nhỏ (vài nghìn dòng mỗi lô, có nghỉ) để không khoá bảng lâu và không làm replica lag; (4) đối soát hai nguồn; (5) chuyển đường đọc sang bảng mới, có feature flag để quay lại; (6) dừng ghi cột cũ rồi mới `DROP`. Mỗi bước đều rollback được. `ALTER TABLE` lớn trên MySQL nên dùng online DDL (`ALGORITHM=INPLACE/INSTANT`) hoặc công cụ như gh-ost/pt-online-schema-change.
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
| expand–contract migration | /ɪkˈspænd ˈkɒntrækt/ | đổi schema theo kiểu mở rộng rồi thu hẹp, không downtime | "I'd split the table with an expand–contract migration so every step can be rolled back." |
| lossless decomposition | /ˈlɒsləs ˌdiːkɒmpəˈzɪʃn/ | tách bảng không mất thông tin | "A normal-form decomposition must be lossless: joining the pieces gives back exactly the original rows." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
