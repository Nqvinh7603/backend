---
order: 20
difficulty: easy
minutes: 6
access: pro
kind: fix
orderMatters: false
tables: [users]
title:
  vi: "Sửa SQL của AI: đếm người chưa khai quốc gia ra 0"
  en: "Fix the AI's SQL: users without a country counted as 0"
prompt:
  vi: |
    Đội dữ liệu cần biết bao nhiêu phần trăm người dùng chưa khai quốc gia.

    **Yêu cầu**

    Trả về một dòng: tổng số người dùng, số người **chưa khai** quốc gia (`country` là NULL) và tỉ lệ phần trăm, làm tròn 1 chữ số thập phân. Truy vấn của AI bên dưới sai; sửa lại. Nó luôn ra 0 người chưa khai.

    **Đầu ra**

    - Cột: `total_users`, `missing_country`, `missing_pct`.
  en: |
    The data team needs the percentage of users with no country.

    **Task**

    Return one row: the total number of users, the number with **no** country (`country` is NULL) and the percentage, rounded to 1 decimal. The AI's query below is wrong; fix it. It always reports 0 missing.

    **Output**

    - Columns: `total_users`, `missing_country`, `missing_pct`.
hints:
  - vi: "`COUNT(country)` chỉ đếm giá trị khác NULL, nên lọc `country IS NULL` rồi đếm `country` luôn ra 0."
    en: "`COUNT(country)` counts only non-NULL values, so filtering `country IS NULL` and then counting `country` is always 0."
  - vi: "`COUNT(*) FILTER (WHERE country IS NULL)`; nhân `100.0` trước khi chia để khỏi chia nguyên."
    en: "`COUNT(*) FILTER (WHERE country IS NULL)`; multiply by `100.0` before dividing to avoid integer division."
buggy: |
  -- AI: "how many users have no country"
  SELECT COUNT(*) AS total_users,
         COUNT(country) FILTER (WHERE country IS NULL) AS missing_country,
         ROUND(COUNT(country) FILTER (WHERE country IS NULL) * 100 / COUNT(*), 1) AS missing_pct
  FROM users;
solution: |
  SELECT COUNT(*) AS total_users,
         COUNT(*) FILTER (WHERE country IS NULL) AS missing_country,
         ROUND(COUNT(*) FILTER (WHERE country IS NULL) * 100.0 / COUNT(*), 1) AS missing_pct
  FROM users;
explain:
  vi: |
    `COUNT(*)` đếm dòng, `COUNT(cột)` đếm giá trị khác NULL. Còn một bẫy nữa: `bigint * 100 / bigint` là phép chia nguyên (700 / 40 ra 17, không phải 17.5), nên nhân với `100.0` (numeric) trước.
  en: |
    `COUNT(*)` counts rows, `COUNT(column)` counts non-NULL values. There is a second trap: `bigint * 100 / bigint` is integer division (700 / 40 gives 17, not 17.5), so multiply by `100.0` (numeric) first.
mistakes:
  - sql: "@buggy"
    why:
      vi: "`missing_country` ra 0 dù có 7 người chưa khai quốc gia. `COUNT(country)` bỏ qua NULL, nên đếm cột này trên các dòng NULL luôn được 0; so `country = NULL` cũng không khớp dòng nào."
      en: "`missing_country` is 0 although 7 users have no country. `COUNT(country)` skips NULLs, so counting that column over NULL rows always gives 0; `country = NULL` matches nothing either."
  - sql: |
      SELECT COUNT(*) AS total_users,
             COUNT(*) FILTER (WHERE country IS NULL) AS missing_country,
             ROUND(COUNT(*) FILTER (WHERE country IS NULL) * 100 / COUNT(*), 1) AS missing_pct
      FROM users;
    why:
      vi: "Tỉ lệ ra 17.0 thay vì 17.5. `700 / 40` là phép chia hai số nguyên, nên phần thập phân mất trước khi `ROUND` chạy: xem lại kiểu dữ liệu của hai số này."
      en: "The percentage is 17.0 instead of 17.5. `700 / 40` divides two integers, so the decimals are gone before `ROUND` runs: check the types of the two numbers."
  - sql: |
      SELECT COUNT(*) AS total_users,
             COUNT(*) FILTER (WHERE country IS NULL) AS missing_country,
             ROUND(COUNT(country) FILTER (WHERE country IS NULL) * 100 / COUNT(*), 1) AS missing_pct
      FROM users;
    why:
      vi: "`missing_country` đã đúng (7) nhưng `missing_pct` ra 0.0. Hoặc biểu thức phần trăm vẫn dùng `COUNT(country)`, hoặc `7 / 40` bị chia nguyên thành 0 trước khi nhân 100."
      en: "`missing_country` is right (7) but `missing_pct` is 0.0. Either the percentage still uses `COUNT(country)`, or `7 / 40` becomes 0 by integer division before it is multiplied by 100."
  - sql: |
      SELECT COUNT(*) AS total_users,
             COUNT(CASE WHEN country IS NULL THEN 1 ELSE 0 END) AS missing_country,
             ROUND(COUNT(CASE WHEN country IS NULL THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS missing_pct
      FROM users;
    why:
      vi: "Cả 40 người bị tính là chưa khai quốc gia. `COUNT` đếm mọi giá trị khác NULL, kể cả 0 và `false`, nên các dòng rơi vào `ELSE 0` vẫn được đếm."
      en: "All 40 users are counted as having no country. `COUNT` counts every value that is not NULL, including 0 and `false`, so rows that fall into `ELSE 0` are counted too."
---
