---
title: "Thay đổi schema thế nào để deploy không downtime, chạy migration ở đâu và rollback ra sao?"
level: senior
access: pro
order: 650
subtopic: delivery
tags: [deployment, database, migration, flyway]
posts: [chien-luoc-deploy-rolling-blue-green-canary, ci-cd-pipeline-cho-backend, twelve-factor-app]
related: [blue-green-vs-canary-deployment, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "Cần đổi tên cột `name` thành `full_name` trong lúc rolling deploy (code cũ và mới cùng chạy). Cách nào an toàn?"
  options:
    - "Một migration `RENAME COLUMN` chạy cùng lúc với bản code mới"
    - "Mỗi pod tự chạy migration khi khởi động, pod nào lên trước thì đổi"
    - "Expand/contract: thêm cột mới, ghi cả hai, backfill, sau mới xoá cột cũ"
    - "Cứ đổi tên; nếu lỗi thì rollback deploy là DB tự quay lại"
  answer: 2
  why: "Lúc rolling, code cũ vẫn đọc `name`, nên schema phải tương thích với cả hai bản; expand/contract chia việc thành nhiều release. Rename một lần làm code cũ lỗi ngay, và rollback deploy không rollback DB."
---

## Trả lời ngắn

Dùng **expand/contract** qua nhiều release để schema luôn **tương thích với cả code cũ và mới**, vì lúc rolling cả hai cùng chạy trên một DB. Migration chạy **một lần, trước khi code mới nhận traffic**; sai thì **roll forward** bằng migration mới.

```mermaid
flowchart TD
  E["Expand: thêm cột mới<br/>ghi cả hai"] --> B["Backfill theo lô"]
  B --> R["Chuyển đọc sang cột mới"]
  R --> S["Ngừng ghi cột cũ"]
  S --> C["Contract: xoá cột cũ"]
```

**3 ý phải nói:**

1. **Expand → backfill → chuyển đọc → ngừng ghi cũ → contract**, mỗi bước là **một release** rollback được.
2. Migration chạy ở **Job/bước pipeline riêng**, đúng một lần, trước traffic; online thì `CREATE INDEX CONCURRENTLY`, `lock_timeout`.
3. Rollback deploy **không rollback DB**: deploy lại image cũ, còn migration sai thì sửa bằng **migration mới**.

## 1. Đổi tên cột `name` → `full_name` thế nào?

1. **Expand**: thêm cột `full_name` (nullable); code **ghi cả hai**, vẫn đọc `name`.
2. **Backfill theo lô** (ví dụ 5.000 dòng/lần) để không khoá bảng lâu, không phình replication lag.
3. Code **đọc `full_name`**, vẫn ghi cả hai.
4. **Ngừng ghi** `name`.
5. **Contract**: xoá `name` ở release sau, khi chắc không còn bản nào dùng.

Mỗi bước là **một release riêng** có thể rollback.

## 2. Chạy migration ở đâu?

| Cách | Ưu | Nhược |
|---|---|---|
| Flyway lúc app khởi động | Đơn giản | N replica tranh nhau (Flyway khoá bảng history nhưng vẫn chậm khởi động); migration dài làm fail startup probe |
| Init container | Chạy trước app | Vẫn chạy theo từng pod |
| Job/bước pipeline riêng | Đúng một lần, quan sát được | Cần điều phối thứ tự |

## 3. Migration online an toàn cần gì?

- PostgreSQL: **`CREATE INDEX CONCURRENTLY`**; thêm cột có default không rewrite bảng (từ PG 11); đặt **`lock_timeout`** để không chặn cả hệ thống khi chờ khoá.
- MySQL 8: `ALGORITHM=INSTANT/INPLACE`, hoặc **gh-ost/pt-osc** cho bảng lớn.

## 4. Rollback thế nào?

- Flyway Community **không có undo**; undo dữ liệu đã ghi gần như luôn rủi ro hơn **forward fix**.
- Lỗi logic: **tắt feature flag trước**, rollback code sau.

## Câu hỏi nối tiếp

- **Đổi kiểu cột hoặc tách bảng?** Cùng mẫu: cấu trúc mới song song, ghi kép, backfill, chuyển đọc, dọn cũ.
- **Sửa migration đã chạy được không?** Không (checksum Flyway sẽ báo lỗi); luôn thêm file mới.
- **Bẫy:** "Rollback deploy là rollback cả DB." Dữ liệu đã ghi theo schema mới không tự quay lại.

::::deep[Đo thời gian khoá trước khi lên production]
Cho CI chạy migration trên **bản sao dữ liệu cỡ production** (snapshot đã ẩn danh) và đo thời gian chạy, loại khoá lấy được. Một `ALTER TABLE` chỉ mất 50 ms trên bảng test 1.000 dòng có thể khoá 10 phút trên bảng 200 triệu dòng. Công cụ lint như squawk bắt sẵn các mẫu nguy hiểm (thêm `NOT NULL` không default, index không concurrently).
::::
