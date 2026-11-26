---
title: "Thay đổi schema thế nào để deploy không downtime, chạy migration ở đâu và rollback ra sao?"
level: senior
access: pro
order: 190
tags: [deployment, database, migration, flyway]
posts: [chien-luoc-deploy-rolling-blue-green-canary, ci-cd-pipeline-cho-backend, twelve-factor-app]
related: [blue-green-vs-canary-deployment, zero-downtime-rolling-update-graceful-shutdown]
---

## Trả lời ngắn

Dùng expand/contract qua nhiều release để schema luôn tương thích với cả code cũ và mới, vì lúc rolling cả hai cùng chạy trên một DB. Migration chạy một lần, trước khi code mới nhận traffic, tốt nhất là một Job/bước pipeline riêng thay vì mỗi replica tự chạy lúc khởi động. Rollback là deploy lại image cũ; DB giữ nguyên vì đã tương thích ngược, migration sai thì sửa bằng migration mới (roll forward).

## Giải thích sâu

### Đổi tên cột `name` → `full_name`

1. **Expand:** thêm cột `full_name` (nullable). Code ghi cả hai cột, vẫn đọc `name`.
2. **Backfill** theo lô (ví dụ 5.000 dòng/lần) để không khoá bảng lâu, không phình replication lag.
3. Code đọc `full_name`, vẫn ghi cả hai.
4. Ngừng ghi `name`.
5. **Contract:** xoá `name` ở release sau, khi chắc chắn không còn bản nào dùng.

Mỗi bước là một release riêng có thể rollback.

### Chạy migration ở đâu

| Cách | Ưu | Nhược |
|---|---|---|
| Flyway lúc app khởi động | Đơn giản | N replica tranh nhau (Flyway khoá bảng history nhưng vẫn làm chậm khởi động), migration dài làm fail startup probe |
| Init container | Trước app | Vẫn chạy theo từng pod |
| Job/bước pipeline riêng | Chạy đúng một lần, quan sát được | Cần điều phối thứ tự |

Migration phải an toàn khi chạy online: PostgreSQL `CREATE INDEX CONCURRENTLY`, thêm cột có default (PG 11+ không rewrite bảng), đặt `lock_timeout` để không chặn cả hệ thống khi chờ khoá; MySQL 8 dùng `ALGORITHM=INSTANT/INPLACE` hoặc gh-ost/pt-osc cho bảng lớn.

### Rollback

Flyway Community không có undo, và undo dữ liệu đã ghi gần như luôn rủi ro hơn forward fix. Lỗi logic: tắt feature flag trước, rollback code sau.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Đổi kiểu cột hoặc tách bảng?" — cùng mẫu: cấu trúc mới song song, ghi kép, backfill, chuyển đọc, dọn cũ.
- Ý ghi điểm: CI chạy kiểm tra migration trên bản sao dữ liệu cỡ production để đo thời gian khoá.
- Không sửa migration đã chạy ở production (checksum Flyway sẽ báo lỗi); luôn thêm file mới.
- **Hiểu lầm thường gặp:** rollback deploy là rollback được cả DB; dữ liệu đã ghi theo schema mới không tự quay lại.
