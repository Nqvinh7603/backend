---
title: "SQL trên database E-Learning: duyệt truy vấn AI viết cho rating, tiến độ học và schema"
description: "Vì sao dashboard khoá học báo 37 chương cho khoá 4 chương, tỉ lệ hoàn thành 112%: fan-out khi join xuống bảng con, tử và mẫu lệch nhau, cột course_id dư thừa. Cách duyệt SQL và schema AI viết trên database E-Learning."
date: 2026-11-17
area: database
level: mid
access: pro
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

- Join xuống bảng con làm dòng cha lặp lại (**fan-out**): đếm cha bằng `COUNT(DISTINCT)` hoặc tổng hợp từng cấp trong CTE.
- Rating thuộc lượt đăng ký `user_course`, có thể NULL; xếp theo trung bình cần ngưỡng số lượt đánh giá.
- Tỉ lệ %: tử và mẫu cùng bộ lọc, `NULLIF` chống chia 0, `100.0` tránh chia nguyên; vượt 100% là có lỗi.
- `course_id` dư thừa trong `user_course_lesson` có thể lệch với `lesson → chapter → course`.
- MySQL 8.4 bỏ qua `REFERENCES` viết inline trong cột; khai báo foreign key ở mức bảng.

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
- MySQL kiểm tra lại foreign key bằng `SHOW CREATE TABLE`.
### Điểm phỏng vấn
- Vì sao rating ở `user_course`? → Thuộc tính của quan hệ N–M học viên và khoá.
- Tính % hoàn thành thế nào? → Hai CTE đếm riêng, LEFT JOIN, `NULLIF`, `100.0`.
- `course_id` dư thừa ở bảng tiến độ? → Có thể lệch, cần kiểm tra hoặc FK ghép.
### Lỗi thường gặp
- `course_id` trong `user_course_lesson` lệch với `lesson → chapter → course`, không constraint nào báo.
- Viết `REFERENCES` inline trong MySQL: bị bỏ qua, không có foreign key.
- Lọc bảng phải của LEFT JOIN ở `WHERE`, mất dòng.
::::

## 1. Vấn đề

Dashboard AI viết cho nền tảng học online: khoá "SQL cơ bản" có 4 chương, 37 bài, nhưng cột "số chương" ghi 37. Bảng tỉ lệ hoàn thành có 40 học viên ở mức 112%. Không câu nào báo lỗi.

## 2. Ý chính

Mỗi lần join xuống bảng con, **mỗi dòng cha lặp lại** theo số dòng con. Quy tắc: đếm ở cấp nào thì tổng hợp ở cấp đó trước, rồi mới join lên. Trước khi viết, hỏi: một dòng kết quả là gì, và mỗi JOIN nhân dòng lên mấy lần.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `COUNT(DISTINCT ch.id)` | đếm cha sau một lần join xuống con | cần `SUM`/`AVG` trên cột cha |
| CTE tổng hợp từng cấp | tỉ lệ, tổng, join nhiều cấp | một bảng, không join |
| `HAVING COUNT(uc.rating) >= 10` | xếp theo điểm trung bình | sản phẩm đã chọn trung bình có trọng số |
| Composite foreign key | cột dư thừa phải khớp đường gốc | bỏ được hẳn cột dư thừa |

## 3. Trong SQL

Tỉ lệ hoàn thành viết đúng: hai CTE cùng bộ lọc, rồi LEFT JOIN vào lượt đăng ký (chạy trên MySQL 8.4 và PostgreSQL).

```sql
WITH course_size AS (            -- mẫu: số bài ACTIVE mỗi khoá
  SELECT ch.course_id, COUNT(*) AS total
  FROM chapter ch JOIN lesson l ON l.chapter_id = ch.id
  WHERE ch.status = 'ACTIVE' AND l.status = 'ACTIVE'
  GROUP BY ch.course_id
), done AS (                     -- tử: cùng bộ lọc với mẫu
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

Ngôn ngữ khác: JPA, Prisma, Django ORM đếm qua collection cũng fan-out; đọc SQL sinh ra trong log.

## 4. Làm việc với AI

**Giao cho AI:** bản nháp từ đề và DDL, dữ liệu mẫu có ca biên (khoá rỗng, bài bị ẩn, tiến độ ghi sai khoá).

**Tự kiểm trong code AI viết:**

- [ ] Sau join xuống bảng con, `COUNT` trên bảng cha có `DISTINCT`, hoặc đã tổng hợp sẵn trong CTE.
- [ ] Tỉ lệ: tử và mẫu cùng điều kiện `status`, có `NULLIF(…, 0)` và `100.0`; dữ liệu mẫu không ra dòng nào trên 100%.
- [ ] Join `user_course_lesson` đủ ba cột khoá: `user_id`, `course_id`, `lesson_id`.
- [ ] DDL cho MySQL 8.4 khai báo foreign key ở mức bảng; kiểm bằng `SHOW CREATE TABLE`.

## 5. Bài tập

### Bài 1: Duyệt câu "tỉ lệ hoàn thành, một câu, không cần CTE"

AI ghi "gọn hơn bản CTE, kết quả như nhau". Người mới xong 2/10 bài hiện 100%; người chưa học hiện NULL thay vì 0. Tìm lỗi, nêu dữ liệu tối thiểu chứng minh, sửa.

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
- **Lỗi:** `ON` thiếu `ucl.lesson_id = l.id`. Mỗi bài ghép với **mọi** dòng tiến độ của lượt đăng ký.
- **Dữ liệu chứng minh:** một khoá, 10 bài ACTIVE; học viên A có 2 dòng DONE. Sau join có 10 × 2 = 20 dòng, `SUM` = 20, `COUNT(l.id)` = 20, ra 100.00. Mong đợi 20.00.
- **Ca NULL:** học viên chưa học: `ucl.status = 'DONE'` là NULL ở mọi dòng, `SUM` toàn NULL là NULL.
- **Sửa:** thêm `AND ucl.lesson_id = l.id AND ucl.status = 'DONE'` vào `ON`, tính `100.0 * COUNT(ucl.lesson_id) / NULLIF(COUNT(l.id), 0)`.
- **Còn sót:** `JOIN chapter` là INNER, khoá chưa có chương ACTIVE làm mất luôn lượt đăng ký. Bản hai CTE ở mục 3 giữ đủ.
::::

### Bài 2: Chọn giữa hai thiết kế tài khoản

Schema có ba bảng `user`, `teacher`, `admin` cùng cột đăng nhập. AI đề xuất gộp thành một bảng `account` có `role`. Sắp tới giảng viên được mua khoá học. Chọn, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **một bảng `account` + `role`**: ba bảng buộc một người vừa học vừa dạy có hai tài khoản, `username` chỉ unique trong từng bảng, đăng nhập phải tra ba nơi.

| | Ba bảng riêng | Một `account` + `role` |
| --- | --- | --- |
| Được | FK `course.teacher_id → teacher` bảo đảm người dạy là giáo viên | đăng nhập, phân quyền, khoá tài khoản ở một chỗ |
| Mất | trùng cột, một người không giữ được hai vai | FK không kiểm được "phải có role TEACHER" |

Bù phần mất bằng bảng hồ sơ `teacher_profile(account_id PK/FK, bio)` để `course.teacher_id` trỏ vào; nhiều vai trò thì dùng `account_role`. Giữ ba bảng chỉ khi các loại người dùng thật sự tách biệt (admin nội bộ đăng nhập qua SSO riêng).

Góp ý thêm khi review: `status` nên là `ENUM`/`CHECK`, `rating` cần `CHECK (rating BETWEEN 1 AND 5)`, `password` nên là `password_hash`, và cần cột `completed_at`.
::::

### Bài 3: Đọc một sự cố

Sau đợt nhập dữ liệu cũ, 40 học viên khoá "SQL cơ bản" ở mức 112%. Câu tỉ lệ thiếu dòng `AND ch.course_id = ucl.course_id`. `SHOW CREATE TABLE user_course_lesson` không có `FOREIGN KEY` nào, dù migration có `lesson_id BIGINT NOT NULL REFERENCES lesson(id)`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** script nhập ghi tiến độ bài khoá khác dưới `course_id` của khoá SQL. Mẫu chỉ đếm bài khoá SQL, tử đếm cả bài lạ, nên vượt 100%. Không gì chặn vì `REFERENCES` inline bị MySQL 8.4 bỏ qua (từ 9.0 mới thực thi).
- **15 phút:** đếm dòng lệch, thêm điều kiện kiểm vào báo cáo, dừng script nhập.

```sql
SELECT COUNT(*) AS drifted
FROM user_course_lesson ucl
JOIN lesson  l  ON l.id  = ucl.lesson_id
JOIN chapter ch ON ch.id = l.chapter_id
WHERE ch.course_id <> ucl.course_id;
```

- **Sửa gốc:** dọn dòng lệch, khai báo `FOREIGN KEY (...)` ở mức bảng. Muốn database tự chặn lệch thì thêm `course_id` vào `lesson` với `UNIQUE (id, course_id)` và dùng composite foreign key `(lesson_id, course_id) → lesson(id, course_id)`. Thêm bước CI so `information_schema.REFERENTIAL_CONSTRAINTS` với danh sách foreign key mong đợi.
::::

## Tóm tắt

- Mỗi JOIN xuống bảng con nhân dòng cha; tổng hợp ở cấp con trước rồi mới join lên.
- Tỉ lệ: tử và mẫu cùng bộ lọc, `NULLIF`, `100.0`; vượt 100% là có lỗi.
- Rating có thể NULL; xếp theo trung bình cần ngưỡng số lượt.
- Cột dư thừa cần constraint (composite foreign key) hoặc join kiểm tra.
- MySQL 8.4 bỏ qua `REFERENCES` inline; kiểm bằng `SHOW CREATE TABLE`.

Đọc thêm: [Bài tập SQL: JOIN và GROUP BY](/posts/bai-tap-sql-join-group-by).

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
