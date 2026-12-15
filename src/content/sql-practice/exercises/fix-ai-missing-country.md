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
---
