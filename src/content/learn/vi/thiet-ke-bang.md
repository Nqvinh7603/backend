---
title: Thiết kế bảng
goal: Từ câu "cần lưu những gì" vẽ ra được các bảng và cách chúng nối với nhau.
minutes: 18
---

Bạn muốn gắn nhãn cho khoản chi: "Tết", "Gia đình", "Công tác". Một khoản có thể mang nhiều nhãn. Thêm cột `tag` thì chỉ giữ được một nhãn. Thêm `tag1`, `tag2`, `tag3` thì tới nhãn thứ tư lại kẹt. Vấn đề nằm ở cách chia bảng.

## Nói dễ hiểu

Hãy viết ra một câu mô tả rồi đọc kỹ nó:

> Mỗi **khoản chi** thuộc nhiều nhất một **nhóm**. Mỗi khoản chi có thể mang nhiều **nhãn**, và một nhãn dùng cho nhiều khoản chi.

- Danh từ đứng riêng được thì thành **bảng**: khoản chi, nhóm, nhãn.
- Thông tin mô tả nó thì thành **cột**: ngày, ghi chú, số tiền.
- Chữ "một" và "nhiều" cho biết cách nối.

**Một-nhiều** (one-to-many): một nhóm có nhiều khoản chi. Bên "nhiều" giữ `id` của bên "một". Cột đó gọi là **khoá ngoại** (foreign key).

**Nhiều-nhiều** (many-to-many): khoản chi và nhãn. Không bên nào giữ được bên kia trong một ô, nên cần **bảng nối** (join table) ở giữa. Mỗi dòng của nó là một lần gắn nhãn.

## Viết thử

Bảng `expense` bạn dùng từ đầu được tạo như sau. `REFERENCES` khai báo khoá ngoại:

```sql
CREATE TABLE expense (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id bigint REFERENCES category (id),
    spent_on    date   NOT NULL,
    note        text,
    amount      bigint NOT NULL CHECK (amount > 0)
);
```

`category_id` không có `NOT NULL`, vì khoản chi được phép chưa xếp nhóm. Giờ thêm nhãn và bảng nối:

```sql run
CREATE TABLE tag (
    id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE
);

CREATE TABLE expense_tag (
    expense_id bigint REFERENCES expense (id),
    tag_id     bigint REFERENCES tag (id),
    PRIMARY KEY (expense_id, tag_id)
);

INSERT INTO tag (name) VALUES ('Tết'), ('Gia đình');
INSERT INTO expense_tag (expense_id, tag_id)
VALUES (13, 1), (13, 2), (14, 2);

SELECT e.note, t.name AS tag
FROM expense e
JOIN expense_tag et ON et.expense_id = e.id
JOIN tag t ON t.id = et.tag_id
ORDER BY e.id, t.id;
```

```output
CREATE TABLE
CREATE TABLE
INSERT 0 2
INSERT 0 3
      note      |   tag
----------------+----------
 Vé xe về quê   | Tết
 Vé xe về quê   | Gia đình
 Quà Giáng sinh | Gia đình
```

Khoá chính gồm **hai cột**: cặp (khoản chi, nhãn) không được trùng, nên không gắn một nhãn hai lần.

## Bên trong máy

Sơ đồ các bảng và cách chúng nối nhau gọi là **ERD** (entity relationship diagram). Đầu có ba nhánh là phía "nhiều", `PK` là khoá chính, `FK` là khoá ngoại:

```mermaid
erDiagram
    category |o--o{ expense : "có"
    expense ||--o{ expense_tag : "được gắn"
    tag ||--o{ expense_tag : "dùng ở"
    category {
        bigint id PK
        text name
    }
    expense {
        bigint id PK
        bigint category_id FK
        date spent_on
        text note
        bigint amount
    }
    expense_tag {
        bigint expense_id PK, FK
        bigint tag_id PK, FK
    }
    tag {
        bigint id PK
        text name
    }
```

Máy kiểm tra khoá ngoại ở cả hai phía. Khi bạn ghi khoản chi, máy tìm nhóm đó trong `category`:

```sql fails
INSERT INTO expense (category_id, spent_on, note, amount)
VALUES (99, '2026-12-24', 'Bánh kem', 200000);
```

```output
ERROR:  insert or update on table "expense" violates foreign key constraint "expense_category_id_fkey"
DETAIL:  Key (category_id)=(99) is not present in table "category".
```

Khi bạn xoá một nhóm, máy tìm xem còn khoản chi nào giữ số đó không:

```sql fails
DELETE FROM category WHERE id = 1;
```

```output
ERROR:  update or delete on table "category" violates foreign key constraint "expense_category_id_fkey" on table "expense"
DETAIL:  Key (id)=(1) is still referenced from table "expense".
```

Nhờ vậy không bao giờ có khoản chi chỉ tới một nhóm không tồn tại. Bạn muốn xoá khoản chi thì các lần gắn nhãn mất theo? Khai báo `REFERENCES expense (id) ON DELETE CASCADE` ở bảng nối.

## Chỗ hay sai

**Nhét danh sách vào một ô**, như `'Tết, Gia đình'`. Khi đó khoá ngoại không kiểm tra được gì. Tìm `LIKE '%Tết%'` thì ra cả `Tết Trung thu`. Đổi tên một nhãn là phải sửa chữ ở từng dòng. Thấy một ô chứa danh sách, hãy nghĩ tới bảng nối.

**Sợ lặp dữ liệu tới mức lưu sai.** Luật chung là mỗi sự thật ghi ở **một** chỗ. Nhưng hai thứ giống nhau chưa chắc là một sự thật. Đơn hàng cần giữ **giá lúc mua** ở từng dòng hàng, dù bảng sản phẩm đã có cột giá. Tháng sau sản phẩm tăng giá, hoá đơn cũ không được đổi theo.

Cũng có lúc người ta cố ý lưu lặp cho nhanh, như tổng chi từng tháng. Đổi lại, sửa một khoản chi là phải sửa cả tổng. Chỉ làm vậy khi đã đo và thấy cộng trực tiếp quá chậm.

## Tự làm

Thiết kế cho một trung tâm ngoại ngữ: mỗi lớp có một giáo viên, một giáo viên dạy nhiều lớp, một học viên học nhiều lớp.

1. Viết câu mô tả ra giấy, gạch chân danh từ.
2. Viết `CREATE TABLE` cho `teacher`, `course`, `student`, `enrollment`. Bảng được nhắc tới trong `REFERENCES` phải tạo trước.
3. Thêm một giáo viên, hai lớp, hai học viên và ba lượt đăng ký.
4. Viết câu `SELECT` in tên học viên kèm tên lớp.
5. Dán tất cả vào khung soạn của một bài bất kỳ ở [Luyện SQL](https://steelreed.com/practice/sql/) rồi bấm Chạy. Bỏ qua phần chấm.
6. Thêm từng câu sai vào trước `SELECT` để xem máy từ chối.

Bạn đã đúng khi: câu `SELECT` ra ba dòng, đăng ký vào lớp số 99 bị từ chối, và đăng ký một học viên hai lần vào cùng một lớp cũng bị từ chối.

## Tự kiểm tra

::::deep[Vì sao khoá ngoại nằm ở `expense`, không phải ở `category`?]
Một khoản chi chỉ có một nhóm nên một ô là đủ. Đặt ngược lại thì một ô phải giữ cả danh sách khoản chi.
::::

::::deep[Bảng `enrollment` cần lưu ngày đăng ký. Đặt cột đó ở đâu?]
Ở chính `enrollment`. Ngày đăng ký không phải của học viên, cũng không phải của lớp, mà của lần học viên đó vào lớp đó.
::::

::::deep[Chuyện gì xảy ra nếu bỏ khoá ngoại và chỉ kiểm tra ở Java?]
Giữa lúc Java thấy nhóm còn đó và lúc ghi khoản chi, người khác có thể đã xoá nhóm. Khoản chi đó sẽ chỉ tới một nhóm không còn, và `JOIN` âm thầm bỏ mất nó.
::::

## Khi phỏng vấn hỏi

:::interview[Quan hệ nhiều-nhiều được lưu thế nào trong database?]{level=junior}
**Bằng một bảng nối, giữ khoá ngoại tới cả hai bảng. Khoá chính thường là cặp hai cột đó.**

Mỗi dòng là một lần liên kết, nên không giới hạn số lượng và cặp trùng bị từ chối. Thông tin của chính mối liên kết, như ngày đăng ký hay số lượng, cũng nằm ở bảng nối.
:::
