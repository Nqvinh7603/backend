---
title: "Kể về một pet project bạn thiết kế end-to-end: chọn đề tài, kiến trúc và vì sao không làm microservices ngay?"
level: mid
access: pro
order: 250
tags: [pet-project, architecture, monolith]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, booking-system-data-model, trade-off-analysis-like-senior]
---

## Trả lời ngắn

Chọn một nghiệp vụ nhỏ nhưng không cho phép sai, ví dụ ví điện tử, vì nó buộc phải dùng đúng transaction, lock, idempotency, outbox, cache và messaging; sổ cái còn cho cách tự kiểm tra (tổng bút toán khớp số dư). Bắt đầu bằng modular monolith với một database, chỉ tách service khi đã hiểu ranh giới nghiệp vụ và có lý do cụ thể. Kể theo cấu trúc: vấn đề → yêu cầu có số → kiến trúc → quyết định khó và trade-off → cách kiểm chứng → bài học.

## Giải thích sâu

**Lộ trình theo phase:**

| Phase | Nội dung | Học được |
|---|---|---|
| 1 | `wallet-service` monolith, Postgres, chuyển tiền trong một transaction | Lock, isolation, idempotency |
| 2 | Redis cache, outbox, Kafka cho sự kiện | Consistency giữa DB và message |
| 3 | Tách `payment-service`, `notification-service` | Saga, message trùng/muộn, tracing |

Vì sao không microservices từ đầu: khi chưa hiểu nghiệp vụ, ranh giới vạch sai rất đắt để sửa; tách sớm chỉ đổi lời gọi hàm lấy lời gọi mạng có thể lỗi, mất transaction chung, thêm deploy và monitoring. Phase 3 cho thấy rõ cái giá đó, và chính điều đó là thứ đáng kể trong phỏng vấn.

**Chọn công nghệ có lý do:** Spring MVC + virtual thread cho service nghiệp vụ vì JPA/JDBC là blocking và trọng tâm là transaction; WebFlux chỉ ở gateway và endpoint SSE, nơi giữ nhiều kết nối chờ I/O.

**Kiểm chứng:** integration test với Testcontainers bắn 100 lệnh chuyển song song và khẳng định tổng tiền không đổi; load test có p95; dashboard metric.

**Dùng AI minh bạch:** nói rõ phần tự viết (domain logic, ranh giới transaction, SQL, test chứng minh race) và phần để agent sinh (build, Docker Compose, UI), và bạn đã review/kiểm chứng nó thế nào.

## Mẹo trả lời / Câu hỏi nối tiếp

- Chuẩn bị 2–3 quyết định khó có số liệu; người phỏng vấn sẽ đào sâu vào đó chứ không phải danh sách công nghệ.
- Nối tiếp: "Nếu làm lại bạn đổi gì?" — có câu trả lời thật thể hiện tự đánh giá.
- Ý ghi điểm: nói được giới hạn hiện tại (single region, chưa có đối soát tự động) và cách mở rộng.
- **Hiểu lầm thường gặp:** pet project càng nhiều công nghệ càng ấn tượng. Ít công nghệ nhưng giải thích được vì sao mới ghi điểm.
