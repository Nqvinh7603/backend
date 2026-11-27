---
title: "SQL trên database E-Learning: duyệt truy vấn AI viết cho rating, tiến độ học và schema"
description: "Vì sao dashboard khoá học báo 37 chương cho khoá 4 chương, tỉ lệ hoàn thành 112%: fan-out khi join xuống bảng con, tử và mẫu lệch nhau, cột course_id dư thừa. Cách duyệt SQL và schema AI viết trên database E-Learning, kèm 9 câu luyện tay."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [e-learning-schema, left-join, fan-out, window-functions, schema-review, check-constraint]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · **6. SQL trên database E-Learning**

:::summary
```mermaid
flowchart LR
  C["course"] --> CH["chapter"] --> L["lesson"]
  U["user"] --> UC["user_course: rating"]
  C --> UC
  UC --> UCL["user_course_lesson: tiến độ"]
  L --> UCL
```

- Join xuống bảng con làm dòng cha lặp lại (fan-out): đếm cha bằng `COUNT(DISTINCT)` hoặc tổng hợp từng cấp trong CTE.
- Rating thuộc lượt đăng ký `user_course`, có thể NULL; xếp theo trung bình cần ngưỡng số lượt đánh giá.
- Tỉ lệ %: tử và mẫu cùng bộ lọc, `NULLIF` chống chia 0, `100.0` tránh chia nguyên; số vượt 100% là có lỗi.
- `course_id` dư thừa trong `user_course_lesson` có thể lệch với `lesson → chapter → course`; chặn bằng join kiểm tra hoặc khoá ngoại ghép.
- Review schema: một `account` + role, trạng thái dùng `ENUM`/`CHECK`, MySQL 8.4 bỏ qua `REFERENCES` inline.

**Đọc tiếp nếu:** bạn sắp duyệt báo cáo hay migration AI viết cho một schema nhiều cấp cha–con.
:::

::::sheet
### Dữ liệu nằm ở đâu
**Rating** thuộc lượt đăng ký `user_course`, không thuộc `course`. Tiến độ từng bài nằm ở `user_course_lesson`; bài thuộc khoá qua chương.

```mermaid
flowchart TD
  U["user"] --> UC["user_course: rating, review"]
  C["course"] --> UC
  UC --> UCL["user_course_lesson: tiến độ"]
  C --> CH["chapter"]
  CH --> L["lesson"]
  L --> UCL
```

### Fan-out khi join xuống con
Join `course → chapter → lesson` làm mỗi chương **lặp lại** theo số bài, nên `COUNT(ch.id)` ra số bài chứ không phải số chương.

```sql
SELECT c.name,
  COUNT(DISTINCT ch.id) AS chapters,
  COUNT(l.id)           AS lessons
FROM course c
LEFT JOIN chapter ch ON ch.course_id = c.id
LEFT JOIN lesson l   ON l.chapter_id = ch.id
GROUP BY c.id, c.name;
```

### LEFT JOIN: lọc ở ON
Điều kiện trên bảng bên phải đặt ở **`ON`**. Đặt ở `WHERE` thì dòng NULL bị loại, LEFT JOIN thành INNER JOIN.

| Đặt `status = 'DONE'` ở | Kết quả |
| --- | --- |
| `ON` | Học viên chưa học vẫn hiện, đếm 0 |
| `WHERE` | Mất học viên chưa học gì |

### Tỉ lệ phần trăm và xếp hạng
Tổng số bài và số bài DONE tính ở **hai CTE riêng** (tránh fan-out), cả hai chỉ đếm bài `ACTIVE`, rồi mới ghép.

- `100.0 * done / NULLIF(total, 0)`: tránh chia nguyên và chia 0
- Tử và mẫu lọc khác nhau: tỉ lệ vượt 100%
- `LIMIT 5` cắt ngang đồng hạng; muốn giữ dùng `DENSE_RANK`
- Xếp theo điểm trung bình: cần ngưỡng số lượt đánh giá

### Review schema như một PR
Schema đủ để học JOIN, nhưng là PR thật thì có nhiều chỗ cần sửa.

| Vấn đề | Đề xuất |
| --- | --- |
| Ba bảng user, teacher, admin | Một `account` + role |
| `status varchar` tự do | `ENUM` hoặc `CHECK` |
| Không có `completed_at` | Thêm cột, ghi một lần |
| Cột tên `order` (từ khoá) | Đổi thành `position` |

### Ghi nhớ
- Đếm cha sau khi join xuống con: `COUNT(DISTINCT)` hoặc CTE.
- Với `SUM`, `DISTINCT` không cứu được: tổng hợp trước khi join.
- `updated_date` là lúc sửa dòng, không phải lúc hoàn thành.
- MySQL kiểm tra lại khoá ngoại bằng `SHOW CREATE TABLE`.
### Điểm phỏng vấn
- Vì sao rating ở `user_course`? → Thuộc tính của quan hệ N–M học viên và khoá.
- Tính % hoàn thành thế nào? → Hai CTE đếm riêng, LEFT JOIN, `NULLIF`, `100.0`.
- `course_id` dư thừa ở bảng tiến độ? → Có thể lệch, cần kiểm tra hoặc FK ghép.
### Lỗi thường gặp
- `course_id` trong `user_course_lesson` lệch với `lesson → chapter → course`, không ràng buộc nào báo.
- Viết `REFERENCES` inline trong MySQL: bị bỏ qua, không có khoá ngoại.
- Lọc bảng phải của LEFT JOIN ở `WHERE`, mất dòng.
::::

## 1. Vấn đề thật

Dashboard AI viết cho nền tảng học online: khoá "SQL cơ bản" có 4 chương, 37 bài, nhưng cột "số chương" ghi 37. Bảng tỉ lệ hoàn thành có 40 học viên ở mức 112%. Không câu nào báo lỗi.

## 2. Vì sao số bị nhân lên mà query vẫn chạy

**Ý chính:** mỗi lần join xuống bảng con, mỗi dòng cha lặp lại theo số dòng con; hàm tổng hợp trên cột cha đếm cả các bản lặp đó.

```mermaid
flowchart LR
  C["1 khoá"] --> CH["4 chương"] --> L["37 bài"]
  L --> R["37 dòng sau JOIN: COUNT(ch.id) = 37"]
```

Không riêng SQL: JPA `JOIN FETCH` hai collection cùng lúc, hay pandas `merge` rồi `sum`, cũng nhân dòng như vậy.

| Bẫy | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| `COUNT(ch.id)` sau join xuống bài | 4 chương báo 37 | mỗi chương lặp theo số bài |
| `SUM` trên cột cha sau join con | tổng nhân N lần | `DISTINCT` gộp nhầm giá trị trùng |
| Tử và mẫu lọc khác nhau | tỉ lệ vượt 100% | mẫu bỏ bài ẩn, tử vẫn đếm |
| `course_id` dư thừa lệch | bài khoá Java tính vào khoá SQL | không FK nào ép bài thuộc đúng khoá |
| `updated_date` làm "lúc hoàn thành" | "gần nhất" sai sau job sửa dữ liệu | cột ghi lúc sửa dòng, không phải lúc DONE |

Bẫy LEFT JOIN và NULL: [bài tập SQL thư viện](/posts/bai-tap-sql-join-group-by).

## 3. Mô hình tư duy

**Ý chính:** đếm ở cấp nào thì tổng hợp ở cấp đó trước, rồi mới join lên. Trước khi viết, hỏi: một dòng kết quả là gì, và mỗi JOIN nhân dòng lên mấy lần.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `COUNT(DISTINCT ch.id)` | đếm cha sau một lần join xuống con | cần `SUM`/`AVG` trên cột cha |
| CTE tổng hợp từng cấp | tỉ lệ, tổng, hoặc join nhiều cấp | một bảng, không join |
| `HAVING COUNT(uc.rating) >= 10` | xếp theo điểm trung bình, loại khoá ít lượt | sản phẩm đã chọn trung bình có trọng số |
| `DENSE_RANK` | top N giữ người đồng hạng | số suất cố định, cần đúng N dòng |
| Cột `completed_at` ghi một lần | sự kiện nghiệp vụ cần thời điểm | chỉ cần biết lúc sửa dòng |
| Khoá ngoại ghép | cột dư thừa phải khớp đường gốc | bỏ được hẳn cột dư thừa |

## 4. Trong SQL: MySQL và PostgreSQL

**Ý chính:** tỉ lệ hoàn thành viết đúng là hai CTE cùng bộ lọc rồi LEFT JOIN vào lượt đăng ký (cú pháp chạy được trên MySQL 8.4 và PostgreSQL).

```sql
WITH course_size AS (            -- mẫu: số bài ACTIVE của mỗi khoá
  SELECT ch.course_id, COUNT(*) AS total
  FROM chapter ch JOIN lesson l ON l.chapter_id = ch.id
  WHERE ch.status = 'ACTIVE' AND l.status = 'ACTIVE'
  GROUP BY ch.course_id
),
done AS (                        -- tử: cùng bộ lọc với mẫu
  SELECT ucl.user_id, ucl.course_id, COUNT(*) AS done
  FROM user_course_lesson ucl
  JOIN lesson l   ON l.id = ucl.lesson_id AND l.status = 'ACTIVE'
  JOIN chapter ch ON ch.id = l.chapter_id AND ch.status = 'ACTIVE'
                 AND ch.course_id = ucl.course_id   -- chặn course_id lệch
  WHERE ucl.status = 'DONE'
  GROUP BY ucl.user_id, ucl.course_id
)
SELECT uc.user_id, uc.course_id,
       ROUND(100.0 * COALESCE(d.done, 0) / NULLIF(cs.total, 0), 2) AS percent_done
FROM user_course uc
LEFT JOIN course_size cs ON cs.course_id = uc.course_id
LEFT JOIN done d ON d.user_id = uc.user_id AND d.course_id = uc.course_id;
```

Ngôn ngữ khác: JPA, Prisma, Django ORM đếm qua collection cũng fan-out; dùng `count(distinct …)` và đọc SQL sinh ra trong log.

::::deep[Schema E-Learning đầy đủ và quy ước giá trị]
**Ý chính:** ba bảng tài khoản riêng; rating ở `user_course`, tiến độ ở `user_course_lesson`, bài thuộc khoá qua chương.

Schema theo sơ đồ vật lý, tên bảng đổi sang snake_case, giữ nguyên các cột; `lesson` không có `course_id`. Thiết kế ERD từng bước ở [Database: ERD, JOIN, GROUP BY — Bài 1](/posts/database-erd-join-group-by), phía JPA ở cụm [ORM và JPA](/posts/orm-va-jpa).

```sql
-- Người học (bảng User trong sơ đồ). Giáo viên và admin là bảng RIÊNG, không phải role.
user(id PK, username UNIQUE, password, status, nickname, created_date, updated_date)
full_name(id PK, first_name, mid_name, last_name, status, created_date, updated_date,
          user_id FK -> user)                          -- 1-1 với user
address(id PK, country, city, district, street, address_detail)
user_address(user_id FK, address_id FK, PK(user_id, address_id))   -- N-M

admin(id PK, username UNIQUE, password, status, created_date, updated_date)
teacher(id PK, username UNIQUE, password, status, name, created_date, updated_date)

course(id PK, name, description, status, teacher_id FK -> teacher, created_date, updated_date)  -- teacher 1-N course
chapter(id PK, name, description, status, `order`, course_id FK, created_date, updated_date)
lesson(id PK, name, description, status, type, url, `order`, chapter_id FK, created_date, updated_date)

-- Đăng ký học: cũng là nơi lưu rating và review của học viên cho khoá học
user_course(user_id FK, course_id FK, rating, review, status, created_date, updated_date,
            PK(user_id, course_id))
-- Tiến độ từng bài của một lượt đăng ký
user_course_lesson(user_id, course_id, lesson_id FK, status, created_date, updated_date,
                   PK(user_id, course_id, lesson_id), FK(user_id, course_id) -> user_course)
```

Quy ước giá trị (ghi chú trên sơ đồ):

| Cột | Giá trị |
| --- | --- |
| `user_course.status`, `user_course_lesson.status` | `START`, `PROCESSING`, `DONE` (tiến độ) |
| `status` của các bảng "cấu hình": user, admin, teacher, course, lesson | `ACTIVE`, `INACTIVE` |
| `lesson.type` | `VIDEO`, `PDF`, `DOCX`, `SLIDE` |

| Đề nói | Cột |
| --- | --- |
| "Bài đã hoàn thành" | `user_course_lesson.status = 'DONE'` |
| "Điểm đánh giá khoá học" | `user_course.rating` |
| "Tài khoản bị khoá" | `user.status = 'INACTIVE'` |
| "Khoá đang dạy" | `course.status = 'ACTIVE'` |

:::pitfall[Sơ đồ hay gặp có lỗi chính tả và mâu thuẫn Teacher–Course]{level=junior}
Sơ đồ ghi `Tearcher`, `tearcher_id`, `User_Course_Lession`, `SLICE`; đúng là `Teacher`, `teacher_id`, `User_Course_Lesson`, `SLIDE`. Sơ đồ Chen vẽ Course–Teacher **N–M**, sơ đồ vật lý có `course.teacher_id` là **1–N**; khoá nhiều giảng viên thì cần bảng nối `course_teacher`.
:::

**Vì sao lỗi tên và lệch quan hệ cần sửa sớm**

- Tên sai đã lên production thì đổi tên là một migration có downtime, hoặc phải chạy song song hai tên.
- Hai mức thiết kế (Chen và vật lý) phải khớp; 1–N nghĩa là mỗi khoá một giáo viên.
- Quy ước giá trị trong bảng trên lấy từ ghi chú trên sơ đồ.
::::

::::deep[MySQL khác PostgreSQL trên schema này]
| Chủ đề | MySQL 8.4 LTS | PostgreSQL |
| --- | --- | --- |
| Cột tên `order` | quote `` `order` `` | quote `"order"` |
| Ghép chuỗi theo nhóm | `GROUP_CONCAT(u.username SEPARATOR ', ')` | `string_agg(u.username, ', ')` |
| `REFERENCES` viết inline trong cột | 8.4 parse rồi bỏ qua; từ 9.0 (gồm 9.7 LTS) thực thi | thực thi |
| NULL khi `ORDER BY … DESC` | NULL coi là nhỏ nhất, xuống cuối | mặc định `NULLS FIRST`, lên đầu |
| `SUM(ucl.status = 'DONE')` | được (boolean là 0/1) | lỗi; viết `COUNT(*) FILTER (WHERE …)` |
| `CHECK` | thực thi từ 8.0.16 | thực thi |

`CONCAT_WS` có ở cả hai. Lời giải luyện tay dưới đây viết cho MySQL 8.4.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết join nhiều cấp đúng cú pháp; nó hay sai ở số lần nhân dòng, bộ lọc tử và mẫu, và ràng buộc schema không có thật.

**Giao cho AI:** bản nháp từ đề và DDL, dữ liệu mẫu có ca biên (khoá rỗng, bài bị ẩn, tiến độ ghi sai khoá).

**Tự kiểm trong code AI viết:**

- [ ] Mỗi lần join xuống bảng con, `COUNT` trên bảng cha có `DISTINCT`, hoặc đã tổng hợp sẵn trong CTE.
- [ ] Không có `SUM`/`AVG` trên cột bảng cha sau khi join xuống con.
- [ ] Tỉ lệ: tử và mẫu cùng điều kiện `status = 'ACTIVE'`, có `NULLIF(…, 0)` và `100.0`; dữ liệu mẫu không ra dòng nào trên 100%.
- [ ] Join `user_course_lesson` đủ ba cột khoá: `user_id`, `course_id`, `lesson_id`.
- [ ] Mọi `status` đều có alias bảng (`u.status` là tài khoản, `uc.status` là tiến độ).
- [ ] DDL cho MySQL 8.4 khai báo khoá ngoại ở mức bảng; kiểm bằng `SHOW CREATE TABLE`.

**Prompt mẫu:**

```text
Đây là DDL database E-Learning (MySQL 8.4) và đề báo cáo.
Viết câu SQL, rồi trước khi đưa kết quả:
1. Nói một dòng kết quả là gì, và với mỗi JOIN, nó nhân số dòng lên bao nhiêu lần.
2. Với mỗi COUNT/SUM/AVG, chứng minh nó không đếm bản lặp do fan-out.
3. Nếu có tỉ lệ: liệt kê bộ lọc của tử và của mẫu cạnh nhau.
4. Sinh dữ liệu mẫu: khoá rỗng, bài INACTIVE, học viên chưa học, một dòng tiến độ ghi sai course_id; kèm kết quả mong đợi tính tay.
5. Chỉ ra chỗ nào schema không ràng buộc điều câu SQL đang giả định.
```

## 6. Bài tập thời AI

**Ý chính:** tìm số lần nhân dòng và chỗ schema không bảo vệ trước khi tin con số.

### Bài 1: Duyệt câu "tỉ lệ hoàn thành, một câu, không cần CTE"

AI viết câu dưới (MySQL 8.4), mô tả "gọn hơn bản CTE, kết quả như nhau". Người mới xong 2/10 bài hiện 100%; người chưa học hiện NULL thay vì 0. Tìm lỗi, nêu dữ liệu tối thiểu chứng minh, sửa.

```sql
SELECT uc.user_id, uc.course_id,
       ROUND(100.0 * SUM(ucl.status = 'DONE') / COUNT(l.id), 2) AS percent_done
FROM user_course uc
JOIN chapter ch ON ch.course_id = uc.course_id AND ch.status = 'ACTIVE'
JOIN lesson  l  ON l.chapter_id = ch.id        AND l.status  = 'ACTIVE'
LEFT JOIN user_course_lesson ucl
       ON ucl.user_id = uc.user_id AND ucl.course_id = uc.course_id
GROUP BY uc.user_id, uc.course_id;
```

::::deep[Lời giải Bài 1]
- **Lỗi:** `ON` của `user_course_lesson` thiếu `ucl.lesson_id = l.id`. Mỗi bài ghép với **mọi** dòng tiến độ của lượt đăng ký: fan-out kiểu tích Descartes.
- **Dữ liệu chứng minh:** một khoá, một chương, 10 bài ACTIVE; học viên A có 2 dòng tiến độ, cả hai DONE. Sau join có 10 × 2 = 20 dòng, `SUM` = 20, `COUNT(l.id)` = 20, ra 100.00. Mong đợi 20.00.
- **Ca NULL:** học viên B chưa học: 10 dòng có `ucl` NULL, `ucl.status = 'DONE'` là NULL, `SUM` của toàn NULL là NULL.
- **Sửa nhanh:** thêm `AND ucl.lesson_id = l.id AND ucl.status = 'DONE'` vào `ON` (mỗi bài khớp tối đa một dòng nhờ khoá chính), rồi tính `100.0 * COUNT(ucl.lesson_id) / NULLIF(COUNT(l.id), 0)`.
- **Còn sót:** `JOIN chapter` là INNER, nên khoá chưa có chương ACTIVE làm mất luôn lượt đăng ký. Bản hai CTE ở mục 4 giữ được mọi lượt đăng ký và dễ kiểm hơn.
::::

### Bài 2: Chọn giữa hai thiết kế tài khoản

AI đề xuất hai bản: (A) giữ ba bảng `user`, `teacher`, `admin` như schema hiện tại; (B) một bảng `account` có `role`. Sắp tới giảng viên được mua khoá của người khác. Chọn, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2: góp ý review và đánh đổi]
**Yêu cầu:** đọc schema E-Learning (khối "Schema E-Learning đầy đủ" ở mục 4) như một PR thiết kế, liệt kê vấn đề và đề xuất bản tốt hơn.

Schema đủ để học JOIN, nhưng nếu là PR thật, mình sẽ góp ý:

1. **Ba bảng tài khoản trùng lặp.** `user`, `teacher`, `admin` đều có `username`, `password`, `status`. Hệ quả: người vừa học vừa dạy cần hai tài khoản; `username` chỉ unique trong từng bảng; đăng nhập phải tra ba nơi.
2. **`full_name` tách thành bảng 1–1** là chuẩn hoá thừa: mỗi lần hiện tên thêm một JOIN mà không được gì (tên không dùng chung giữa các user). Gộp các cột tên vào bảng tài khoản.
3. **Trạng thái là `varchar(50)` tự do**: không gì chặn `'DONEE'` hay `'active'`. Dùng `ENUM`, `CHECK` (MySQL thực thi từ 8.0.16) hoặc bảng tham chiếu có khoá ngoại.
4. **`rating` không có ràng buộc miền** (`CHECK (rating BETWEEN 1 AND 5)`), **`password`** nên là `password_hash`, và **không có `completed_at`** cho sự kiện quan trọng nhất của hệ thống học.
5. **`order` là từ khoá**, và nên có `UNIQUE (chapter_id, position)` để hai bài không cùng vị trí.
6. **`course.name varchar(50)`** quá ngắn cho tên khoá học thực tế.

:::tradeoff[Tài khoản E-Learning: ba bảng user/teacher/admin riêng hay một bảng account có role]{level=senior}
| | Ba bảng riêng (như schema trên) | Một bảng `account` + `role` |
| --- | --- | --- |
| Được | Cột riêng từng loại, không cột NULL; FK `course.teacher_id → teacher` bảo đảm người dạy là giáo viên | Đăng nhập, phân quyền, khoá tài khoản ở một chỗ, khớp Spring Security |
| Mất | Trùng cột đăng nhập, một người không vừa học vừa dạy bằng một tài khoản, username trùng giữa các bảng, đăng nhập tra nhiều nơi | FK không kiểm được "teacher_id phải có role TEACHER": kiểm ở service hoặc dùng bảng hồ sơ |

Hệ thống thật thường chọn cách thứ hai kèm bảng hồ sơ theo vai trò `teacher_profile(account_id PK/FK, bio, ...)` để FK trỏ vào; một người nhiều vai trò thì dùng bảng `account_role`.
:::

Với yêu cầu "giảng viên cũng là học viên", chọn (B): bản (A) buộc một người có hai tài khoản. Giữ (A) chỉ khi ba loại người dùng thật sự tách biệt (ví dụ admin nội bộ đăng nhập qua SSO riêng).
::::

::::deep[Bản schema đề xuất (DDL MySQL 8.4)]
Rút gọn; đã chạy trên MySQL 8.4, `CHECK` và khoá ngoại đều chặn được dữ liệu sai.

```sql
CREATE TABLE account (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  username      VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('STUDENT','TEACHER','ADMIN') NOT NULL,
  status        ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  first_name VARCHAR(100), middle_name VARCHAR(100), last_name VARCHAR(100),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE lesson (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  chapter_id BIGINT NOT NULL,
  name       VARCHAR(255) NOT NULL,
  type       ENUM('VIDEO','PDF','DOCX','SLIDE') NOT NULL,
  url        VARCHAR(1024) NOT NULL,
  position   INT NOT NULL,
  status     ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  UNIQUE (chapter_id, position),
  FOREIGN KEY (chapter_id) REFERENCES chapter(id)
);

CREATE TABLE enrollment (                 -- user_course
  student_id  BIGINT NOT NULL,
  course_id   BIGINT NOT NULL,
  status      ENUM('START','PROCESSING','DONE') NOT NULL DEFAULT 'START',
  rating      TINYINT NULL CHECK (rating BETWEEN 1 AND 5),
  review      VARCHAR(2000) NULL,
  enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, course_id),
  FOREIGN KEY (student_id) REFERENCES account(id),
  FOREIGN KEY (course_id)  REFERENCES course(id)
);

CREATE TABLE lesson_progress (            -- user_course_lesson
  student_id   BIGINT NOT NULL,
  course_id    BIGINT NOT NULL,
  lesson_id    BIGINT NOT NULL,
  status       ENUM('START','PROCESSING','DONE') NOT NULL DEFAULT 'START',
  completed_at TIMESTAMP NULL,
  PRIMARY KEY (student_id, course_id, lesson_id),
  FOREIGN KEY (student_id, course_id) REFERENCES enrollment(student_id, course_id),
  FOREIGN KEY (lesson_id) REFERENCES lesson(id),
  INDEX idx_recent_done (student_id, status, completed_at),
  CHECK ((status = 'DONE') = (completed_at IS NOT NULL))  -- DONE thì phải có completed_at
);
```
::::

### Bài 3: Đọc một sự cố

Sau đợt nhập dữ liệu cũ, 40 học viên khoá "SQL cơ bản" ở mức 112%. Câu tỉ lệ thiếu dòng `AND ch.course_id = ucl.course_id`. `SHOW CREATE TABLE user_course_lesson` không có `FOREIGN KEY` nào, dù migration AI viết có `lesson_id BIGINT NOT NULL REFERENCES lesson(id)`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** script nhập ghi tiến độ bài khoá khác dưới `course_id` của khoá SQL. Mẫu chỉ đếm bài thuộc khoá SQL, tử đếm cả bài lạ, nên tỉ lệ vượt 100%. Không gì chặn vì migration viết `REFERENCES` inline, và MySQL 8.4 bỏ qua nó.
- **15 phút:** đếm dòng lệch, thêm điều kiện kiểm tra vào báo cáo, báo đội nhập dữ liệu dừng script.

```sql
SELECT COUNT(*) AS drifted
FROM user_course_lesson ucl
JOIN lesson  l  ON l.id  = ucl.lesson_id
JOIN chapter ch ON ch.id = l.chapter_id
WHERE ch.course_id <> ucl.course_id;
```

- **Sửa gốc:** dọn dòng lệch, khai báo khoá ngoại ở mức bảng, cân nhắc khoá ngoại ghép (bảng dưới), thêm bước CI so `information_schema.REFERENTIAL_CONSTRAINTS` với danh sách khoá ngoại mong đợi.

:::pitfall[Cột course_id dư thừa trong user_course_lesson có thể mâu thuẫn với lesson → chapter → course]{level=senior}
Khoá ngoại chỉ có `(user_id, course_id) → user_course` và `lesson_id → lesson`; **không gì** bảo đảm `lesson_id` thuộc đúng `course_id` (bài thuộc khoá qua `lesson.chapter_id → chapter.course_id`). Một bug có thể ghi tiến độ bài khoá Java vào lượt đăng ký khoá SQL, và báo cáo đọc `ucl.course_id` sai lặng lẽ.

| Cách chặn | Ở đâu |
| --- | --- |
| Join lại `lesson → chapter`, so `ch.course_id = ucl.course_id` (như câu 9) | Lúc truy vấn |
| Kiểm tra trước khi ghi | Service |
| Thêm `course_id` vào `lesson` cùng UNIQUE `(id, course_id)`, dùng khoá ngoại ghép `(lesson_id, course_id) → lesson(id, course_id)` | Database |
:::

:::pitfall[MySQL bỏ qua REFERENCES viết ngay trong định nghĩa cột]{level=senior}
MySQL 8.x, kể cả 8.4 LTS, **parse rồi bỏ qua** `teacher_id BIGINT NOT NULL REFERENCES account(id)`: không lỗi, không constraint, insert `teacher_id = 999` không tồn tại vẫn thành công. Luôn khai báo ở mức bảng `FOREIGN KEY (teacher_id) REFERENCES account(id)`, rồi kiểm tra bằng `SHOW CREATE TABLE` hoặc `information_schema.REFERENTIAL_CONSTRAINTS`.
:::

**REFERENCES inline: MySQL khác PostgreSQL**

- Khoá ngoại inline là cú pháp chuẩn SQL; PostgreSQL thực thi bình thường.
- Vì vậy script copy từ Postgres sang MySQL dễ mất khoá ngoại mà không ai biết.
- Lỗi này lộ ra khi chạy thử chính schema E-Learning.
- Từ MySQL 9.0 (gồm 9.7 LTS), `REFERENCES` inline được thực thi như khoá ngoại thật. Script phải chạy trên cả 8.4 lẫn 9.x thì vẫn viết `FOREIGN KEY (...)` ở mức bảng.
::::

### Luyện tay: 9 câu trên database E-Learning

Cả 9 câu đã chạy trên MySQL 8.4 với dữ liệu mẫu (học viên bị khoá, khoá INACTIVE, chương và bài bị ẩn, khoá rỗng), kết quả đối chiếu bằng tay.

Tự viết hoặc nhờ AI viết, rồi duyệt theo checklist mục 5.

::::deep[Câu 1–3: rating, học viên tích cực, đếm chương và bài]
**Câu 1. Top 5 khoá học có điểm đánh giá cao nhất.**

Mấu chốt: rating nằm trên `user_course`, có thể NULL; cần ngưỡng số lượt để khoá chỉ một đánh giá 5 sao không đứng đầu.

*Lời giải câu 1*
```sql
SELECT c.id, c.name,
       ROUND(AVG(uc.rating), 2) AS avg_rating,
       COUNT(uc.rating)         AS ratings

FROM course c
JOIN user_course uc ON uc.course_id = c.id
WHERE c.status = 'ACTIVE'
  AND uc.rating IS NOT NULL
GROUP BY c.id, c.name
HAVING COUNT(uc.rating) >= 10        -- tránh khoá có đúng 1 đánh giá 5 sao đứng đầu
ORDER BY avg_rating DESC, ratings DESC
LIMIT 5;
```

Học viên có thể đăng ký mà chưa chấm, nên rating NULL. `AVG` và `COUNT(uc.rating)` tự bỏ qua NULL; `WHERE uc.rating IS NOT NULL` chỉ để ý đồ rõ ràng và giảm số dòng phải nhóm.

:::tradeoff[Xếp hạng theo điểm trung bình: ngưỡng số lượt hay trung bình có trọng số]{level=mid}
Ngưỡng tối thiểu (`HAVING COUNT(uc.rating) >= 10`) là quyết định sản phẩm. Nền tảng thật hay dùng trung bình có trọng số (Bayesian average: kéo điểm khoá ít lượt về gần điểm chung).
:::

**Câu 2. Top 5 học viên tham gia nhiều khoá nhất.**

Mấu chốt: mọi dòng `user` là người học, không cần lọc role; tên ở bảng 1–1 nên `LEFT JOIN`; đồng hạng dùng `DENSE_RANK`.

*Lời giải câu 2*
```sql
SELECT u.id, u.username,
       CONCAT_WS(' ', f.last_name, f.mid_name, f.first_name) AS full_name,
       COUNT(*) AS courses
FROM user u
JOIN user_course uc   ON uc.user_id = u.id
LEFT JOIN full_name f ON f.user_id = u.id
GROUP BY u.id, u.username, f.last_name, f.mid_name, f.first_name
ORDER BY courses DESC, u.id
LIMIT 5;
```

- Giáo viên nằm ở bảng `teacher` riêng, nên không cần lọc theo role như ở schema gộp.
- `LEFT JOIN full_name` để người chưa khai tên vẫn hiện. `CONCAT_WS` bỏ qua phần NULL, nên người không có tên đệm không bị thừa dấu cách.
- `u.id` trong `ORDER BY` làm kết quả ổn định khi bằng điểm.

`LIMIT 5` vẫn cắt ngang nếu người thứ 5 và thứ 6 bằng nhau. Muốn giữ cả người đồng hạng thì dùng window function (hàm tính trên một "cửa sổ" dòng mà không gộp dòng):

```sql
SELECT id, username, courses
FROM (
  SELECT u.id, u.username, COUNT(*) AS courses,
         DENSE_RANK() OVER (ORDER BY COUNT(*) DESC) AS rnk
  FROM user u
  JOIN user_course uc ON uc.user_id = u.id
  GROUP BY u.id, u.username
) t
WHERE rnk <= 5;
```

**Câu 3. Top 5 khoá học có nhiều chương và bài học nhất.**

Mấu chốt: đếm chương bằng `COUNT(DISTINCT ch.id)` vì bị fan-out; lọc `status` của chapter/lesson trong `ON` để khoá rỗng vẫn hiện với số 0.

*Lời giải câu 3*
```sql
SELECT c.id, c.name,
       COUNT(DISTINCT ch.id) AS chapters,
       COUNT(l.id)           AS lessons
FROM course c
LEFT JOIN chapter ch ON ch.course_id = c.id  AND ch.status = 'ACTIVE'
LEFT JOIN lesson  l  ON l.chapter_id = ch.id AND l.status  = 'ACTIVE'
WHERE c.status = 'ACTIVE'
GROUP BY c.id, c.name
ORDER BY lessons DESC, chapters DESC
LIMIT 5;
```

Đặt `status = 'ACTIVE'` của chapter và lesson ở `WHERE` sẽ loại các dòng NULL do LEFT JOIN sinh ra, tức biến LEFT JOIN thành INNER JOIN và làm mất khoá chưa có chương.

:::pitfall[Fan-out khi join xuống bảng con làm COUNT bị nhân lên]{level=mid}
*Fan-out* (dòng cha bị nhân bản khi join xuống con): `COUNT(ch.id)` ra số bài, không phải số chương. Dùng `COUNT(DISTINCT ch.id)`, hoặc đếm từng cấp trong subquery/CTE rồi mới ghép.
:::
::::

::::deep[Câu 4–6: hoàn thành gần nhất, tiến độ theo chương, học viên bị khoá]
**Câu 4. 5 bài học mà một học viên hoàn thành gần nhất.**

Mấu chốt: schema không có `completed_at`, chỉ có `updated_date` của dòng DONE, không hẳn là lúc hoàn thành.

*Lời giải câu 4*
```sql
SELECT l.id, l.name AS lesson, c.name AS course, ucl.updated_date AS completed_at
FROM user_course_lesson ucl
JOIN lesson l ON l.id = ucl.lesson_id
JOIN course c ON c.id = ucl.course_id
WHERE ucl.user_id = :userId
  AND ucl.status  = 'DONE'
ORDER BY ucl.updated_date DESC
LIMIT 5;
-- Index gợi ý: (user_id, status, updated_date) để không phải sort cả lịch sử học
```

:::pitfall[updated_date không phải là thời điểm hoàn thành]{level=mid}
`updated_date` là lúc **sửa dòng gần nhất**, không phải lúc chuyển sang DONE: một job sửa dữ liệu là thứ tự "gần nhất" sai mà không ai báo. Sự kiện nghiệp vụ quan trọng cần cột riêng `completed_at`, ghi một lần.
:::

**Thêm về updated_date**

- Một cột mới (ví dụ số giây đã xem) được cập nhật lại cũng làm đổi `updated_date`.
- Cột này cho phép NULL, và `ORDER BY ... DESC` trong MySQL xếp NULL xuống cuối.
- `completed_at` chỉ ghi khi chuyển sang DONE.

**Câu 5. Trong một khoá học cụ thể, mỗi học viên đã hoàn thành bao nhiêu bài ở từng chương** (tên học viên, tên khoá, tên chương, số bài đã xong trong chương).

Mấu chốt: đi từ lượt đăng ký qua **mọi chương** của khoá, rồi mới LEFT JOIN xuống tiến độ, với `ucl.status = 'DONE'` nằm trong `ON`.

*Lời giải câu 5*
```sql
SELECT u.username,
       CONCAT_WS(' ', f.last_name, f.mid_name, f.first_name) AS full_name,
       c.name  AS course,
       ch.name AS chapter,
       COUNT(ucl.lesson_id) AS done_lessons
FROM user_course uc
JOIN user u           ON u.id = uc.user_id
LEFT JOIN full_name f ON f.user_id = u.id
JOIN course c         ON c.id = uc.course_id
JOIN chapter ch       ON ch.course_id = c.id AND ch.status = 'ACTIVE'
LEFT JOIN lesson l    ON l.chapter_id = ch.id AND l.status = 'ACTIVE'
LEFT JOIN user_course_lesson ucl
       ON ucl.user_id   = uc.user_id
      AND ucl.course_id = uc.course_id
      AND ucl.lesson_id = l.id
      AND ucl.status    = 'DONE'
WHERE uc.course_id = :courseId
GROUP BY u.id, u.username, f.last_name, f.mid_name, f.first_name,
         c.name, ch.id, ch.name, ch.`order`
ORDER BY u.username, ch.`order`;
```

Nhờ đi qua mọi chương trước, học viên chưa học chương nào vẫn có dòng với số 0. Đặt `ucl.status = 'DONE'` ở `WHERE` thì các chương chưa xong bài nào biến mất khỏi kết quả.

:::pitfall[`order` là từ khoá dành riêng nên cột tên order phải được quote]{level=junior}
Bảng `chapter` và `lesson` có cột `order`, trùng từ khoá `ORDER BY`. Sau dấu chấm (`ch.order`) MySQL vẫn hiểu là tên cột, nhưng viết `order` không có tiền tố thì lỗi cú pháp: `CREATE TABLE ... (order INT)`, `INSERT INTO chapter(order, ...)`, `ORDER BY order` đều hỏng.

Phải quote: MySQL `` `order` ``, PostgreSQL `"order"`. ORM sinh SQL không quote cũng vỡ (với JPA phải khai báo tên cột có quote hoặc bật quote toàn cục). Đặt tên `position` hoặc `sort_order` ngay từ đầu thì tránh được cả loạt rắc rối này.
:::

**Câu 6. Các khoá học có học viên bị khoá tài khoản, và những học viên đó.**

Mấu chốt: đề mơ hồ, gần trùng câu 8, nên hiểu câu này là bản **nhóm theo khoá** (mỗi khoá một dòng, kèm số và danh sách học viên bị khoá); câu 8 là bản chi tiết từng cặp.

*Lời giải câu 6*
```sql
SELECT c.id AS course_id, c.name AS course,
       COUNT(*) AS locked_students,
       GROUP_CONCAT(u.username ORDER BY u.username SEPARATOR ', ') AS usernames
FROM user_course uc
JOIN user   u ON u.id = uc.user_id AND u.status = 'INACTIVE'
JOIN course c ON c.id = uc.course_id
GROUP BY c.id, c.name;
```

Nếu ý đề là "liệt kê riêng các khoá học bị khoá và các học viên bị khoá" (cả hai bảng đều có `status`), thì đó là hai truy vấn độc lập, có thể ghép bằng `UNION ALL`:

```sql
SELECT 'COURSE' AS kind, id, name AS label FROM course WHERE status = 'INACTIVE'
UNION ALL
SELECT 'USER', id, username FROM user WHERE status = 'INACTIVE';
```

Gặp đề mơ hồ khi làm thật thì hỏi lại người đặt yêu cầu, và ghi lại cách hiểu đã chốt.
::::

::::deep[Câu 7–9: giáo viên đang dạy, tài khoản bị khoá, tỉ lệ hoàn thành]
**Câu 7. Top 5 giáo viên đang dạy nhiều khoá nhất.**

Mấu chốt: "đang dạy" = khoá `ACTIVE` của giáo viên `ACTIVE`; đây là giả định nghiệp vụ, ghi rõ trong review hoặc comment.

*Lời giải câu 7*
```sql
SELECT t.id, t.name, COUNT(*) AS active_courses
FROM teacher t
JOIN course c ON c.teacher_id = t.id AND c.status = 'ACTIVE'
WHERE t.status = 'ACTIVE'
GROUP BY t.id, t.name
ORDER BY active_courses DESC, t.id
LIMIT 5;
```

Khoá đã ngừng (`INACTIVE`) không tính. Lọc thêm `t.status = 'ACTIVE'` vì giáo viên đã bị khoá thì không còn "đang dạy", dù khoá của họ chưa kịp chuyển trạng thái.

**Câu 8. Học viên bị khoá tài khoản đã đăng ký khoá học: username và tên khoá.**

Mấu chốt: hai cột `status` khác nghĩa nằm cạnh nhau (`user.status` là tài khoản ACTIVE/INACTIVE, `user_course.status` là tiến độ START/PROCESSING/DONE), nên luôn ghi alias bảng.

*Lời giải câu 8*
```sql
SELECT u.username, c.name AS course, uc.status AS enrollment_status
FROM user u
JOIN user_course uc ON uc.user_id = u.id
JOIN course c       ON c.id = uc.course_id
WHERE u.status = 'INACTIVE'
ORDER BY u.username, c.name;
```

**Câu 9. Tỉ lệ phần trăm bài đã hoàn thành của mỗi học viên trong mỗi khoá.**

Mấu chốt: tính tổng số bài và số bài DONE ở hai CTE riêng (tránh fan-out), cả hai chỉ đếm bài `ACTIVE`, rồi LEFT JOIN vào lượt đăng ký.

*Lời giải câu 9*
```sql
WITH course_size AS (
  SELECT ch.course_id, COUNT(*) AS total_lessons
  FROM chapter ch
  JOIN lesson l ON l.chapter_id = ch.id
  WHERE ch.status = 'ACTIVE' AND l.status = 'ACTIVE'
  GROUP BY ch.course_id
),
done AS (
  SELECT ucl.user_id, ucl.course_id, COUNT(*) AS done_lessons
  FROM user_course_lesson ucl
  JOIN lesson  l  ON l.id  = ucl.lesson_id AND l.status = 'ACTIVE'
  JOIN chapter ch ON ch.id = l.chapter_id  AND ch.status = 'ACTIVE'
                 AND ch.course_id = ucl.course_id      -- bài phải thật sự thuộc khoá này
  WHERE ucl.status = 'DONE'
  GROUP BY ucl.user_id, ucl.course_id
)
SELECT u.username, c.name AS course,
       COALESCE(d.done_lessons, 0)  AS done_lessons,
       COALESCE(cs.total_lessons, 0) AS total_lessons,
       ROUND(100.0 * COALESCE(d.done_lessons, 0) / NULLIF(cs.total_lessons, 0), 2) AS percent_done
FROM user_course uc
JOIN user   u ON u.id = uc.user_id
JOIN course c ON c.id = uc.course_id
LEFT JOIN course_size cs ON cs.course_id = uc.course_id
LEFT JOIN done d         ON d.user_id = uc.user_id AND d.course_id = uc.course_id
ORDER BY c.name, percent_done DESC;
```

- Tổng số bài đi qua `chapter → lesson`, vì `lesson` không có cột `course_id`.
- Nếu mẫu bỏ bài đã ẩn mà tử vẫn đếm, tỉ lệ có thể vượt 100%.
- `NULLIF(..., 0)` chống chia cho 0 với khoá chưa có bài; `100.0` để ra số thập phân.
- Điều kiện `ch.course_id = ucl.course_id` trong CTE `done` chặn bẫy ở khối dưới.
::::

## Ghi nhớ

- [ ] Rating ở `user_course`: thuộc tính của quan hệ N–M học viên và khoá.
- [ ] Đếm cha sau khi join con: `COUNT(DISTINCT)` hoặc CTE; với `SUM` thì `DISTINCT` không cứu được.
- [ ] Tỉ lệ % không vượt 100%: tử và mẫu cùng bộ lọc, có `NULLIF` và `100.0`.
- [ ] "Hoàn thành gần nhất" cần `completed_at`, không dựa vào `updated_date`.
- [ ] `course_id` dư thừa có thể lệch: chặn ở truy vấn, service hoặc FK ghép.
- [ ] Review schema: `account` + role, `ENUM`/`CHECK`, đổi cột `order`, FK mức bảng trong MySQL 8.4.
- [ ] Duyệt SQL AI viết bằng dữ liệu mẫu có ca biên và kết quả tính tay, không tin lời mô tả "kết quả như nhau".

Tham khảo (kiểm tháng 11/2026): [MySQL 8.4: CREATE TABLE](https://dev.mysql.com/doc/refman/8.4/en/create-table.html), [MySQL 9.7: khoá ngoại](https://dev.mysql.com/doc/refman/9.7/en/create-table-foreign-keys.html), [MySQL: LTS và Innovation](https://dev.mysql.com/doc/refman/9.7/en/mysql-releases.html), [PostgreSQL: ORDER BY](https://www.postgresql.org/docs/current/queries-order.html), [PostgreSQL: FILTER](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-AGGREGATES).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| enrolment / enrollment | /ɪnˈroʊl.mənt/ | lượt đăng ký học | "The rating lives on the enrolment, because it belongs to one learner and one course." |
| progress tracking | /ˈprɑː.ɡres ˈtræk.ɪŋ/ | theo dõi tiến độ | "Lesson progress tracking is a separate table keyed by enrolment and lesson." |
| reserved word | /rɪˈzɝːvd wɝːd/ | từ khoá dành riêng | "`order` is a reserved word, so I'd rename the column to `position`." |
| fan-out | /ˈfæn aʊt/ | nhân bản dòng khi join | "Joining down to lessons fans out the chapters, so I count distinct ids." |
| redundant column | /rɪˈdʌn.dənt ˈkɑː.ləm/ | cột dư thừa | "The redundant course_id can drift from the lesson's real course." |
| composite foreign key | /kəmˈpɑː.zɪt ˈfɔːr.ən kiː/ | khoá ngoại ghép | "A composite foreign key on lesson and course enforces that the lesson belongs to the course." |
| check constraint | /tʃek kənˈstreɪnt/ | ràng buộc kiểm tra | "A check constraint keeps the rating between one and five." |
| over-normalization | /ˌoʊ.vɚ ˌnɔːr.mə.ləˈzeɪ.ʃən/ | chuẩn hoá quá mức | "Splitting the full name into its own 1-1 table is over-normalization." |
| tie / ties | /taɪ/ | đồng hạng | "LIMIT 5 cuts through ties; DENSE_RANK keeps them." |
| ambiguous requirement | /æmˈbɪɡ.ju.əs rɪˈkwaɪɚ.mənt/ | yêu cầu mơ hồ | "When a requirement is ambiguous, I confirm the interpretation and write it down." |

