---
title: Thiết kế bảng
goal: Từ câu "cần lưu những gì" vẽ ra được các bảng và cách chúng nối với nhau.
minutes: 18
---

Tết này Lan về quê và muốn biết cả chuyến đi hết bao nhiêu. Vé xe, quà, tiền mừng tuổi nằm rải ở nhiều nhóm, nên Lan cần gắn thêm nhãn "Tết". Có khoản lại mang hai nhãn, "Tết" và "Gia đình".

Thêm một cột `tag` thì mỗi khoản chỉ giữ được một nhãn. Thêm ba cột `tag1`, `tag2`, `tag3` thì nhãn thứ tư không có chỗ ghi. Ghi cả `'Tết, Gia đình'` vào một ô thì câu tìm `LIKE '%Tết%'` ra luôn cả khoản mang nhãn `Tết Trung thu`.

## Tìm bảng từ danh từ, nối một-nhiều bằng khoá ngoại

Trước khi tạo bảng, viết ra giấy những gì bạn cần lưu rồi gạch chân các danh từ:

> Mỗi khoản chi thuộc nhiều nhất một nhóm. Mỗi khoản chi có thể mang nhiều nhãn, và một nhãn dùng cho nhiều khoản chi.

Mỗi thứ cần lưu riêng thành một bảng: khoản chi, nhóm, nhãn. Thông tin mô tả nó, như ngày hay số tiền, thành cột. Chữ "một" và "nhiều" cho biết nối các bảng thế nào.

Nhóm với khoản chi là quan hệ một-nhiều (one-to-many). Khoản chi chỉ có một nhóm, nên mỗi dòng khoản chi chỉ cần một ô ghi `id` của nhóm. Cột ghi `id` của bảng khác như vậy gọi là khoá ngoại (foreign key), và bảng `expense` bạn dùng từ đầu đã khai nó bằng `REFERENCES`:

```sql
CREATE TABLE expense (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id bigint REFERENCES category (id),
    spent_on    date   NOT NULL,
    note        text,
    amount      bigint NOT NULL CHECK (amount > 0)
);
```

`category_id` không có `NOT NULL` nên được để trống khi khoản chi chưa xếp nhóm.

## Lưu quan hệ nhiều-nhiều bằng bảng nối

Một khoản chi có nhiều nhãn, một nhãn dùng cho nhiều khoản chi, gọi là quan hệ nhiều-nhiều (many-to-many). Một ô chỉ ghi được một `id`, nên đặt khoá ngoại ở bảng nào cũng không đủ. Bạn cần thêm một bảng nối (join table), mỗi dòng ghi một khoản chi được gắn một nhãn:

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

Vé xe về quê có hai nhãn thì bảng nối có hai dòng, thêm nhãn thứ mười cũng chỉ là thêm dòng. Khoá chính ở đây gồm cả hai cột, nên một nhãn không gắn được hai lần vào cùng một khoản.

Sơ đồ các bảng gọi là ERD (entity relationship diagram). Đầu có ba nhánh là phía "nhiều", `PK` là khoá chính, `FK` là khoá ngoại:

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

## Khoá ngoại chặn dòng trỏ tới nhóm không tồn tại

Khoá ngoại còn là một ràng buộc (constraint), luật mà PostgreSQL kiểm tra mỗi khi dữ liệu thay đổi. Thử ghi một khoản chi vào nhóm 99 không tồn tại:

```sql fails
INSERT INTO expense (category_id, spent_on, note, amount)
VALUES (99, '2026-12-24', 'Bánh kem', 200000);
```

```output
ERROR:  insert or update on table "expense" violates foreign key constraint "expense_category_id_fkey"
DETAIL:  Key (category_id)=(99) is not present in table "category".
```

PostgreSQL tìm `id` 99 trong `category`, không thấy nên từ chối ghi. Nó cũng kiểm tra khi bạn xoá ở bảng `category`. Xoá nhóm ăn uống khi còn khoản chi thuộc nhóm đó thì:

```sql fails
DELETE FROM category WHERE id = 1;
```

```output
ERROR:  update or delete on table "category" violates foreign key constraint "expense_category_id_fkey" on table "expense"
DETAIL:  Key (id)=(1) is still referenced from table "expense".
```

Muốn xoá khoản chi thì các dòng gắn nhãn của nó tự xoá theo, hãy khai `REFERENCES expense (id) ON DELETE CASCADE` ở bảng nối.

## Chuẩn hoá bảng và khi nào nên lưu lặp dữ liệu

Mỗi thông tin chỉ nên ghi ở một chỗ, nên tên nhóm nằm riêng một bảng. Cách chia này gọi là chuẩn hoá (normalization). Nhưng hai cột có giá trị giống nhau chưa chắc là cùng một thông tin. Một cửa hàng có cột giá ở bảng sản phẩm, và vẫn phải ghi giá lúc mua vào từng dòng của đơn hàng. Hôm nay hai số bằng nhau. Tháng sau sản phẩm tăng giá, còn hoá đơn cũ phải giữ nguyên.

Cũng có khi người ta cố ý lưu lặp để đọc nhanh hơn (denormalization), như lưu sẵn tổng chi từng tháng. Đổi lại, mỗi lần sửa một khoản chi phải sửa cả tổng, quên một lần là tổng sai. Chỉ nên làm khi đã đo và thấy cộng trực tiếp quá chậm.

## Tự làm

Thiết kế cho một trung tâm ngoại ngữ: mỗi lớp có một giáo viên, một giáo viên dạy nhiều lớp, một học viên học nhiều lớp.

1. Viết câu mô tả ra giấy, gạch chân danh từ.
2. Viết `CREATE TABLE` cho `teacher`, `course`, `student`, `enrollment`. Bảng được nhắc trong `REFERENCES` phải tạo trước.
3. Thêm một giáo viên, hai lớp, hai học viên, ba lượt đăng ký.
4. Viết câu `SELECT` in tên học viên kèm tên lớp.
5. Dán tất cả vào khung soạn của một bài bất kỳ ở [Luyện SQL](https://steelreed.com/practice/sql/) rồi bấm Chạy, bỏ qua phần chấm.
6. Thêm từng câu sai vào trước `SELECT` để xem PostgreSQL từ chối.

Bạn đã đúng khi `SELECT` ra ba dòng, còn đăng ký vào lớp số 99 và đăng ký một học viên hai lần vào cùng một lớp đều bị từ chối.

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
