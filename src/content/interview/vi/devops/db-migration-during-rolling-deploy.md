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
    - "Ai chạy thì vẫn là rename một phát làm pod cũ lỗi, lại thêm nhiều pod tranh nhau chạy migration."
    - "Rollback deploy chỉ đổi lại code. Cột vẫn mang tên mới, nên code cũ quay về là lỗi."
---

## Trả lời ngắn

Dùng **expand/contract** qua nhiều release để schema **hợp với cả code cũ và mới**, vì lúc rolling cả hai cùng chạy. Migration chạy **một lần, trước khi code mới nhận traffic**; sai thì sửa bằng **migration mới**.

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

## 1. Đổi tên cột `name` → `full_name` thế nào?

Giống chuyển nhà mà vẫn nhận thư: đăng ký địa chỉ mới, nhận ở cả hai nơi một thời gian, rồi mới trả nhà cũ.

1. **Expand**: thêm cột `full_name`; code **ghi cả hai**, vẫn đọc `name`.
2. **Chép dữ liệu theo lô** (vài nghìn dòng mỗi lần) để không lock bảng lâu.
3. Code **đọc `full_name`**, vẫn ghi cả hai.
4. **Ngừng ghi** `name`.
5. **Contract**: xoá `name` ở release sau.

## 2. Chạy migration ở đâu?

Chạy ở **một Job hoặc bước pipeline riêng**, đúng một lần. Chạy lúc app khởi động thì các pod xếp hàng chờ khoá của Flyway, và migration dài làm pod quá hạn startup probe, bị restart giữa chừng.

## 3. Migration online cần gì?

- PostgreSQL: `CREATE INDEX CONCURRENTLY`, đặt `lock_timeout` để không chặn cả hệ thống khi chờ khoá. `CONCURRENTLY` không chạy được trong transaction nên migration đó phải chạy ngoài transaction (với Flyway, đặt thêm `flyway.postgresql.transactional.lock=false`); bị ngắt giữa chừng thì index ở trạng thái `INVALID`, drop rồi tạo lại.
- MySQL: `ALGORITHM=INSTANT`, hoặc gh-ost cho bảng lớn.

## Câu hỏi nối tiếp

- **Sửa file migration đã chạy được không?** Không, Flyway kiểm checksum sẽ báo lỗi; luôn thêm file mới.
- **Lỗi logic sau deploy?** Tắt feature flag trước, rollback code sau.
- **Bẫy:** "Rollback deploy là rollback cả DB." Dữ liệu đã ghi theo schema mới không tự quay lại.
