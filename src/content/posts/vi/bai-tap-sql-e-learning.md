---
title: "SQL trên database E-Learning: duyệt truy vấn AI viết cho rating, tiến độ học và schema"
description: "Dashboard báo một khoá 4 chương có tới 37 chương, và 40 học viên đã học xong 112%. Lần theo hai con số đó để thấy join nhân dòng ở đâu, vì sao phần trăm vượt 100, và khoá ngoại nào tưởng có mà không có."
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
Join từ khoá xuống chương rồi xuống bài làm mỗi chương lặp lại theo số bài, nên cần đếm ở cấp nào thì gom ở cấp đó trước rồi mới ghép. Tỉ lệ hoàn thành vượt 100% nghĩa là tử và mẫu đang đếm hai thứ khác nhau. Ở MySQL 8.4, `REFERENCES` viết ngay sau tên cột bị bỏ qua, nên hãy mở `SHOW CREATE TABLE` xem khoá ngoại có thật không.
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

Bạn nhờ AI viết dashboard cho một trang học online, câu nào cũng chạy, không báo lỗi. Người phụ trách khoá "SQL cơ bản" mở ra xem. Khoá có 4 chương và 37 bài, mà cột số chương ghi 37. Kéo xuống bảng tiến độ thì thấy 40 học viên đã học xong 112%.

Hai con số này sai vì hai lý do khác nhau. Con số đầu dễ tìm hơn.

## Bốn chương bị đếm thành 37

```mermaid
flowchart LR
  C["course"] --> CH["chapter"] --> L["lesson"]
  U["user"] --> UC["user_course: rating"]
  C --> UC
  UC --> UCL["user_course_lesson: tiến độ"]
  L --> UCL
```

Muốn có cả số chương lẫn số bài thì câu SQL phải đi từ `course` xuống `chapter`, rồi xuống `lesson`. Chương nào có 10 bài thì sau khi join, dòng của chương đó xuất hiện 10 lần. Cả khoá thành 37 dòng, và `COUNT(ch.id)` đếm đúng 37 dòng ấy. Hiện tượng này tên là fan-out.

Nếu chỉ đếm thì `COUNT(DISTINCT ch.id)` là xong. Tính tổng thì `DISTINCT` không giúp được, vì hai chương cùng dài 90 phút sẽ bị cộng có một lần. Nên trước khi viết, bạn thử nói ra một dòng kết quả là gì, rồi gom xong ở từng cấp mới ghép các cấp lại.

Điểm đánh giá cũng dính chuyện này. `rating` nằm ở `user_course`, vì nó là của một học viên cho một khoá. Lỡ join thêm xuống tiến độ từng bài rồi mới lấy trung bình, người học 30 bài được tính điểm 30 lần. Cột này còn có thể NULL, nên khi xếp hạng khoá, hãy thêm `HAVING COUNT(uc.rating) >= 10`, kẻo khoá có đúng một lượt 5 sao lại đứng đầu.

## Phần trăm cần hai phép đếm riêng

Mẫu là số bài của khoá, tử là số bài học viên đã xong. Mỗi bên gom riêng trong một CTE rồi ghép vào danh sách đăng ký. Câu dưới chạy được ở cả MySQL 8.4 và PostgreSQL:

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

Để ý hai bên cùng lọc `ACTIVE`. Ẩn đi vài bài mà chỉ mẫu biết chuyện đó thì ai học xong từ trước sẽ vượt 100%. `NULLIF` lo cho khoá chưa có bài nào, `100.0` để PostgreSQL không chia số nguyên, còn hai `LEFT JOIN` giữ lại người đã đăng ký mà chưa học, với số 0.

## 112% đến từ đợt nhập dữ liệu

Câu trên dashboard gần giống hệt câu này, chỉ thiếu dòng `AND ch.course_id = ucl.course_id`. Người viết thấy nó thừa, vì bảng tiến độ đã có sẵn `course_id` rồi.

Nhưng một bài thuộc khoá nào là do đường `lesson → chapter → course` quyết định. `course_id` trong bảng tiến độ chỉ là bản chép lại, và bản chép thì có lúc sai. Script nhập dữ liệu cũ đã ghi tiến độ của bài khoá khác dưới mã khoá SQL. Mẫu chỉ đếm bài của khoá SQL, tử đếm luôn cả bài lạ. Dựng lại rất nhanh: khoá 10 bài, học viên xong cả 10, thêm 2 dòng tiến độ của khoá khác. Thiếu dòng kiểm thì ra 120.00, có nó thì ra 100.00.

Dừng script nhập trước, thêm điều kiện vào báo cáo, rồi đếm xem đã lệch bao nhiêu dòng để dọn:

```sql
SELECT COUNT(*) AS drifted
FROM user_course_lesson ucl
JOIN lesson  l  ON l.id  = ucl.lesson_id
JOIN chapter ch ON ch.id = l.chapter_id
WHERE ch.course_id <> ucl.course_id;
```

## Khoá ngoại có trong migration, không có trong bảng

Migration ghi `lesson_id BIGINT NOT NULL REFERENCES lesson(id)`, vậy mà `SHOW CREATE TABLE user_course_lesson` không có dòng `FOREIGN KEY` nào. MySQL 8.4 đọc được cách viết này rồi bỏ qua. MySQL 9.7 thì tạo khoá ngoại thật. Viết `FOREIGN KEY (...)` thành một dòng riêng ở cuối bảng thì bản nào cũng chạy đúng.

Riêng lỗi ở đây, khoá ngoại tới `lesson` vẫn chưa chặn được, vì bài của khoá khác cũng là bài có thật. Muốn database tự chặn thì thêm `course_id` vào `lesson`, đặt `UNIQUE (id, course_id)`, rồi cho cặp `(lesson_id, course_id)` trỏ tới đó. Lúc này `lesson` cũng mang một cột chép, và nó lại cần được buộc vào `chapter`. Nếu dữ liệu chỉ vào qua một service, mình để câu đếm lệch ở trên chạy mỗi đêm là đủ.

## Bài tập

### Bài 1: Một câu cho gọn, không cần CTE

AI gửi bản này, ghi "gọn hơn bản CTE, kết quả như nhau". Người mới xong 2 trên 10 bài hiện 100%, người chưa học thì hiện NULL. Lỗi ở đâu, dữ liệu nhỏ nhất nào đủ để chứng minh, và sửa thế nào?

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
`ON` cuối cùng thiếu `ucl.lesson_id = l.id`, nên mỗi bài ghép với mọi dòng tiến độ của người đó. Dữ liệu chứng minh: một khoá 10 bài, một học viên có 2 dòng `DONE`. Join xong được 20 dòng, `SUM` là 20, `COUNT(l.id)` cũng 20, ra 100.00 trong khi đúng phải là 20.00.

Người chưa học thì `ucl.status` là NULL ở mọi dòng, và `SUM` của toàn NULL là NULL.

Sửa bằng cách thêm `AND ucl.lesson_id = l.id AND ucl.status = 'DONE'` vào `ON`, rồi tính `100.0 * COUNT(ucl.lesson_id) / NULLIF(COUNT(l.id), 0)`. Vẫn còn một chỗ hở: `JOIN chapter` là join thường, nên khoá chưa có chương nào mở thì mất luôn lượt đăng ký. Bản hai CTE giữ được những dòng đó.
::::

### Bài 2: Ba bảng tài khoản hay một

Schema đang có ba bảng `user`, `teacher`, `admin` với cùng mấy cột đăng nhập. AI đề nghị gộp thành một bảng `account` có cột `role`. Sắp tới giảng viên sẽ được mua khoá học. Bạn chọn bên nào, và khi nào thì đổi ý?

::::deep[Lời giải Bài 2]
Mình gộp thành một bảng `account`. Để ba bảng thì người vừa dạy vừa học phải có hai tài khoản, `username` chỉ duy nhất trong từng bảng, và mỗi lần đăng nhập phải tìm ở ba nơi.

Gộp lại thì mất một thứ: trước đây `course.teacher_id` trỏ tới `teacher` nên chắc chắn đó là giảng viên, giờ khoá ngoại tới `account` không kiểm được vai trò. Bù bằng bảng `teacher_profile(account_id, bio)` và cho `course.teacher_id` trỏ vào đó. Một người có nhiều vai thì tách thêm bảng `account_role`.

Mình giữ bảng riêng khi hai loại người dùng thật sự không dính nhau, ví dụ admin là nhân viên nội bộ đăng nhập qua SSO.
::::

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
