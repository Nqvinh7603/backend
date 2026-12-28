---
title: "Tìm kiếm lai (hybrid search) là gì, và vì sao ghép kết quả bằng Reciprocal Rank Fusion?"
level: mid
access: pro
order: 510
subtopic: rag-search
tags: [hybrid-search, rrf, full-text-search, vector-search]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [llm-reduce-latency-p99, hybrid-search-postgres-or-elasticsearch, what-is-rag-and-when-pgvector-is-enough]
quiz:
  question: "Tìm kiếm lai có điểm BM25 (0–25) và cosine (0–1). Ghép hai danh sách thế nào cho đúng?"
  options:
    - "Cộng thẳng hai điểm, tài liệu nào tổng cao hơn đứng trước"
    - "Chỉ giữ nhánh vector, vì nó đã hiểu cả từ đồng nghĩa"
    - "Nhân hai điểm với nhau để thưởng tài liệu xuất hiện ở cả hai"
    - "RRF theo hạng: `Σ 1/(k + hạng)`, thường `k = 60`"
  answer: 3
  why: "Hai điểm khác thang nên cộng thì BM25 lấn át, còn nhân thì tài liệu chỉ có ở một nhánh bị điểm 0; RRF chỉ dùng hạng nên không cần normalize. Bỏ nhánh full-text thì trượt mã, số, tên riêng."
  wrong:
    - "BM25 chạy tới 25 còn cosine tối đa 1, nên tổng gần như chỉ do BM25 quyết định."
    - "Vector bắt nghĩa tốt nhưng hay trượt mã lỗi, số, tên riêng; đó là phần full-text bắt được."
    - "Tài liệu chỉ có ở một nhánh nhận điểm 0 và rơi mất, trong khi tìm kiếm lai cần giữ cả kết quả một bên tìm thấy."
---

## Trả lời ngắn

Chạy full-text và vector song song rồi ghép hai danh sách. Điểm hai bên khác thang, nên RRF bỏ điểm đi, chỉ cộng theo hạng.

```mermaid
flowchart TD
  Q["Câu hỏi"] --> F["Full-text: mã, tên riêng"]
  Q --> V["Vector: đồng nghĩa"]
  F -->|"hạng"| R["RRF: Σ 1/(k + hạng)"]
  V -->|"hạng"| R
  R --> T["Top 10 kết quả"]
```

**3 ý phải nói:**

1. Full-text bắt mã, số, tên riêng.
2. Vector bắt đồng nghĩa, cách nói khác.
3. RRF: điểm = tổng 1 / (60 + hạng).

## 1. Full-text tìm mã lỗi, vector tìm đồng nghĩa

Gõ `ERR-4021` thì full-text tìm ra tài liệu chứa chuỗi đó. Vector hay trượt, vì embedding ghi lại ý chung của đoạn văn, còn một mã lỗi gần như không mang nghĩa.

Gõ "không đăng nhập được" trong khi tài liệu viết "lỗi xác thực" thì ngược lại. Hai câu không chung từ nào nên full-text trượt, vector lại thấy chúng gần nhau. Người dùng gõ cả hai kiểu.

## 2. RRF ghép kết quả theo hạng

Giả sử BM25 ra điểm tới 25, còn cosine cao nhất là 1. Cộng thẳng thì BM25 quyết gần hết. RRF chỉ nhìn tài liệu đứng thứ mấy ở mỗi nhánh:

```sql
-- fts, vec: hai CTE, mỗi cái là top 50 (id, rank) của một nhánh
SELECT id, SUM(1.0 / (60 + rank)) AS score
FROM (SELECT id, rank FROM fts UNION ALL SELECT id, rank FROM vec) t
GROUP BY id ORDER BY score DESC LIMIT 10;
```

Tài liệu đứng hạng 5 ở cả hai nhánh được 2/65, khoảng 0,031. Đứng đầu một nhánh mà vắng ở nhánh kia thì được 1/61, khoảng 0,016. Được cả hai bên tìm thấy thì lên trước, còn kết quả một bên vẫn có chỗ.

## 3. Lọc quyền và đo recall@k

Mỗi nhánh lấy chừng top 50, rồi mới cắt còn 10. Điều kiện lọc quyền phải có trong cả hai nhánh, thiếu một bên là lộ tài liệu. Sau đó đo recall@k và MRR trên câu hỏi thật, so với chạy một nhánh.

## Câu hỏi nối tiếp

- **Số 60 ở đâu ra?** Từ bài báo gốc về RRF. Nó làm hạng 1 và hạng 2 chênh nhau ít, để một nhánh không tự quyết kết quả.
- **Có cần reranker không?** Thêm sau RRF cho vài chục kết quả đầu, nếu đo thấy tốt hơn thật.
- **Bẫy:** Có vector rồi bỏ luôn full-text. Người dùng dán mã đơn hay mã lỗi vào ô tìm kiếm sẽ dễ ra kết quả trật.
