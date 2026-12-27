---
order: -17
difficulty: easy
minutes: 6
access: free
kind: write
orderMatters: false
tables: [categories]
title:
  vi: Thêm một nhóm hàng
  en: Add a product category
prompt:
  vi: |
    Cửa hàng bắt đầu bán đồ làm vườn. Nhóm mới nằm trong nhóm `Home`, là dòng có `id` bằng 5.

    Bảng `categories` không tự sinh `id`, nên bạn phải tự ghi số. Cột `parent_id` giữ `id` của nhóm cha.

    **Yêu cầu**

    Thêm một dòng vào `categories`: `id` là 9, `name` là `Garden`, `parent_id` là 5. Sau đó `SELECT` **toàn bộ** bảng: câu `SELECT` cuối cùng được chấm.

    **Đầu ra**

    - Cột: `id`, `name`, `parent_id`, đủ 9 nhóm.
  en: |
    The shop starts selling garden tools. The new category belongs under `Home`, the row whose `id` is 5.

    The `categories` table does not generate its `id`, so you write the number yourself. The `parent_id` column holds the `id` of the parent category.

    **Task**

    Add one row to `categories`: `id` 9, `name` `Garden`, `parent_id` 5. Then `SELECT` the **whole** table: the last `SELECT` is what gets graded.

    **Output**

    - Columns: `id`, `name`, `parent_id`, for all 9 categories.
hints:
  - vi: "Bài cần hai câu lệnh, mỗi câu kết thúc bằng dấu chấm phẩy: `INSERT` trước, `SELECT` sau."
    en: "You need two statements, each ending with a semicolon: `INSERT` first, then `SELECT`."
  - vi: "`INSERT INTO categories (các cột) VALUES (các giá trị);` Giá trị đứng đúng thứ tự của cột, chữ đặt trong nháy đơn."
    en: "`INSERT INTO categories (columns) VALUES (values);` Values follow the order of the columns, and text goes in single quotes."
solution: |
  INSERT INTO categories (id, name, parent_id)
  VALUES (9, 'Garden', 5);

  SELECT id, name, parent_id
  FROM categories;
explain:
  vi: |
    Bảng này có ba lớp bảo vệ. `id` là khoá chính nên không trùng được. `name` là `NOT NULL` nên không bỏ trống được. `parent_id` phải là `id` của một nhóm có thật. Bạn thử đổi 9 thành 8, hoặc 5 thành 50, để xem PostgreSQL từ chối ra sao.
  en: |
    This table is protected in three ways. `id` is the primary key, so it cannot repeat. `name` is `NOT NULL`, so it cannot be left out. `parent_id` must be the `id` of a category that exists. Try changing 9 to 8, or 5 to 50, and see how PostgreSQL refuses.
mistakes:
  - sql: |
      INSERT INTO categories (id, name) VALUES (9, 'Garden');

      SELECT id, name, parent_id FROM categories;
    why:
      vi: "Nhóm `Garden` đã vào bảng nhưng `parent_id` trống. Cột không nhắc tới trong `INSERT` nhận giá trị mặc định, ở đây là NULL."
      en: "`Garden` is in the table but its `parent_id` is empty. A column you leave out of `INSERT` gets its default, which is NULL here."
  - sql: |
      INSERT INTO categories (id, name, parent_id) VALUES (9, 'Garden', 5);

      SELECT id, name, parent_id FROM categories WHERE id = 9;
    why:
      vi: "Dòng mới đúng rồi, nhưng đề cần cả 9 nhóm. Bỏ `WHERE` ở câu `SELECT` cuối."
      en: "The new row is right, but the task wants all 9 categories. Remove `WHERE` from the last `SELECT`."
  - sql: |
      SELECT id, name, parent_id FROM categories;
    why:
      vi: "Chưa có `Garden`, bảng vẫn 8 dòng. Viết câu `INSERT` ở **trước** câu `SELECT`."
      en: "`Garden` is not there and the table still has 8 rows. Write the `INSERT` **before** the `SELECT`."
---
