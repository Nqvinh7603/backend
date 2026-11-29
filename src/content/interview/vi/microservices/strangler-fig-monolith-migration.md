---
title: "Tách một monolith đang chạy production sang microservices, bạn làm từng bước thế nào?"
level: senior
access: pro
order: 140
subtopic: boundaries
tags: [microservices, migration, strangler-fig]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, microservice-boundaries-database-per-service, kafka-dual-write-outbox]
---

## Trả lời ngắn

**Modular monolith trước** để ranh giới rõ trong code, rồi **strangler fig** (cây đa bóp dần cây chủ): đặt **gateway** phía trước, tách **từng phần** thành service, chạy song song bản cũ và mới, chuyển traffic dần và **luôn có đường quay lui**. **Dữ liệu tách sau cùng**: đồng bộ bằng CDC, shadow read để so kết quả, chuyển đọc rồi mới chuyển ghi.

## 1. Các bước tách thế nào?

1. **Đo và chọn lý do**: phần nào deploy chậm vì phụ thuộc đội khác, phần nào cần scale riêng. Không có lý do đo được thì **dừng ở modular monolith**.
2. **Modular hoá trong monolith**: package theo bounded context, cấm truy cập bảng chéo (ArchUnit, Spring Modulith), giao tiếp qua interface hoặc event nội bộ.
3. **Gateway/routing phía trước** để chuyển được từng route.
4. **Tách phần ngoại vi trước** (thông báo, báo cáo) để luyện pipeline, observability, on-call; phần lõi sau.
5. **Chuyển traffic dần** bằng feature flag hoặc phần trăm route (1% → 10% → 100%), theo dõi error rate, latency.

## 2. Dữ liệu chuyển theo thứ tự nào?

1. Service mới đọc **bản sao đồng bộ qua CDC** (Debezium) từ bảng cũ.
2. **Shadow read**: gọi cả hai, trả kết quả cũ, log khác biệt.
3. **Chuyển đọc** sang service mới.
4. **Chuyển ghi**; monolith đọc qua API hoặc event.
5. **Xoá** bảng/code cũ khi traffic về 0 một thời gian.

## 3. Rủi ro chính là gì?

- **Dual write** trong giai đoạn chuyển: dùng outbox hoặc CDC, không ghi hai nơi trong code.
- **Transaction cũ giờ xuyên service**: cần saga, hoặc giữ phần đó lại chung.
- **Tách quá nhiều cùng lúc** → distributed monolith.

## Tóm tắt

- Modular monolith trước, có lý do đo được mới tách.
- Gateway phía trước, tách từng phần, ngoại vi trước.
- Dữ liệu: CDC → shadow read → chuyển đọc → chuyển ghi → xoá cũ.
- Mỗi bước rollback được, có tiêu chí thành công.

## Câu hỏi nối tiếp

- **Biết đã tách xong một phần thế nào?** Monolith không còn code và bảng của phần đó; service deploy độc lập không cần phối hợp.
- **Phần không tách được theo route?** **Branch by abstraction**: đặt interface trong monolith, đổi implementation dần sang gọi service mới.
- **Bẫy:** "Viết lại từ đầu (big bang rewrite) nhanh hơn." Hệ thống cũ vẫn thay đổi trong lúc viết lại, và ngày chuyển đổi là một rủi ro khổng lồ.

::::deep[Ghi tiêu chí thành công trước khi chuyển traffic]
Trước mỗi nấc 1% → 10% → 100%, ghi rõ ngưỡng: error rate không cao hơn bản cũ quá 0,1 điểm, p99 không tăng quá 20%, tỉ lệ khác biệt trong shadow read dưới 0,01%. Vượt ngưỡng thì quay lui về bản cũ bằng flag, không sửa nóng trên traffic thật. Có số từ trước thì quyết định đi tiếp hay dừng không còn là cảm tính.
::::
