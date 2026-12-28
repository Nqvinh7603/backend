---
title: "Thay đổi schema thế nào để deploy không downtime, chạy migration ở đâu và rollback ra sao?"
level: senior
access: max
order: 1020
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
  wrong:
    - "Trong lúc rolling, pod cũ vẫn query cột `name`; rename xong là chúng lỗi ngay."
    - "Ai chạy thì vẫn là rename trong một bước, làm pod cũ lỗi, lại thêm nhiều pod tranh nhau chạy migration."
    - "Rollback deploy chỉ đổi lại code. Cột vẫn mang tên mới, nên code cũ quay về là lỗi."
---

## Trả lời ngắn

Đổi schema theo expand/contract qua nhiều release, để code cũ và mới cùng chạy được. Migration chạy một lần, trước code mới; sai thì viết migration mới.

```mermaid
flowchart TD
  E["Expand: thêm cột mới<br/>ghi cả hai"] --> B["Backfill theo lô"]
  B --> R["Chuyển đọc sang cột mới"]
  R --> S["Ngừng ghi cột cũ"]
  S --> C["Contract: xoá cột cũ"]
```

**3 ý phải nói:**

1. Thêm mới, chép, chuyển, xoá cũ.
2. Mỗi bước là một release.
3. Rollback deploy không rollback DB.

## 1. Đổi tên cột theo expand/contract

Pod cũ báo `column "name" does not exist` ngay sau `RENAME COLUMN`, vì vẫn `SELECT name`. Muốn đổi sang `full_name` thì đi từng bước:

1. Expand: thêm cột `full_name` cho phép null, rồi deploy code ghi cả hai cột, vẫn đọc `name`.
2. Khi mọi pod đã ghi cả hai, chép dữ liệu cũ sang theo lô vài nghìn dòng để không giữ lock lâu.
3. Code chuyển sang đọc `full_name`, vẫn ghi cả hai. Rollback lúc này vẫn đủ dữ liệu.
4. Bỏ `NOT NULL` ở `name`, rồi deploy code ngừng ghi cột này.
5. Contract: xoá `name` ở release sau.

## 2. Chạy migration trong một Job riêng

Nếu app chạy Flyway lúc khởi động, pod đầu giữ khoá, các pod khác đứng chờ. Migration dài hơn hạn của startup probe là Kubernetes restart pod giữa chừng. Tách ra một Job hoặc bước pipeline, xong mới rollout.

## 3. Tạo index, `ALTER TABLE` không chặn ghi

Trên PostgreSQL, `CREATE INDEX` thường chặn ghi tới khi xong, nên dùng `CREATE INDEX CONCURRENTLY`. Lệnh này không chạy được trong transaction; với Flyway, đặt thêm `flyway.postgresql.transactional.lock=false`. Bị ngắt giữa chừng thì index ở trạng thái `INVALID`, drop rồi tạo lại.

Các lệnh `ALTER TABLE` nên đi kèm `lock_timeout`. Không có nó, lệnh chờ một transaction dài thì mọi query đến sau cũng xếp hàng. MySQL thì thử `ALGORITHM=INSTANT`, không được thì gh-ost.

## Câu hỏi nối tiếp

- **Sửa file migration đã chạy được không?** Không, Flyway kiểm checksum sẽ báo lỗi; thêm file mới.
- **Lỗi logic sau deploy?** Tắt feature flag trước, rollback code sau.
- **Bẫy:** Rollback deploy chỉ đưa code cũ về. Cột đã xoá vẫn mất, và code cũ cần nó là lỗi.
