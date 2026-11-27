---
title: "Tìm kiếm lai (hybrid search) là gì, và vì sao ghép kết quả bằng Reciprocal Rank Fusion?"
level: mid
access: free
order: 230
tags: [hybrid-search, rrf, full-text-search, vector-search]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-reranker-latency-incident, hybrid-search-postgres-or-elasticsearch, what-is-rag-and-when-pgvector-is-enough]
---

## Trả lời ngắn

Tìm kiếm lai chạy song song full-text và vector rồi ghép kết quả. Full-text bắt đúng mã, số, tên riêng; vector bắt đồng nghĩa và cách diễn đạt khác; mỗi bên trượt đúng chỗ bên kia giỏi. Điểm hai bên không cùng thang nên ghép theo hạng bằng RRF: `score = Σ 1 / (k + hạng)`, với `k = 60` là giá trị thường dùng.

## Giải thích sâu

### Mỗi nhánh trượt ở đâu

| Câu hỏi | Full-text | Vector |
| --- | --- | --- |
| "lỗi E1042" | khớp đúng | E1024 gần nghĩa, dễ nhầm |
| "áo chống nước" | không có từ "chống" trong "áo mưa không thấm" | tìm ra |

Model embedding nén cả đoạn thành một vector, nên hai mã chỉ khác hai ký tự nằm gần như cùng chỗ. Inverted index chỉ biết từ nào có trong tài liệu, không biết đồng nghĩa.

### Vì sao không cộng điểm

`ts_rank_cd` hay BM25 không có giới hạn trên và đổi theo độ dài tài liệu; khoảng cách cosine nằm trong [0, 2]. Cộng có trọng số hai thứ đó thì một bên lấn át. RRF chỉ dùng hạng: tài liệu đứng đầu cả hai nhánh được 2/61, đứng đầu một nhánh được 1/61. Không cần chuẩn hoá, ít tham số.

### Làm đúng

- Mỗi nhánh lấy rộng (30-100) rồi mới ghép; lấy 5 mỗi nhánh thì RRF không có gì để ghép.
- Lọc quyền ở **cả hai** nhánh.
- Elasticsearch có retriever `rrf` với `rank_constant` mặc định 60; trong PostgreSQL viết hai CTE và `SUM(1.0 / (60 + r))`.
- Đo recall@k và MRR trên câu hỏi thật trước và sau.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc nguồn của `k = 60`: bài báo gốc (Cormack và cộng sự, 2009), cũng là mặc định của Elasticsearch.
- Nối tiếp: "Muốn nghiêng về một nhánh?" → RRF có trọng số, chỉnh trên tập đo.
- **Hiểu lầm thường gặp:** `0,5 × bm25 + 0,5 × cosine` là đủ. Không chuẩn hoá thì đó là chọn một nhánh một cách ngẫu nhiên.
