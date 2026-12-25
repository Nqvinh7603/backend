---
title: "Làm RAG với Spring AI thế nào? VectorStore và QuestionAnswerAdvisor làm gì?"
level: mid
access: pro
order: 830
subtopic: spring-ai
tags: [spring-ai, rag, vector-store]
posts: [rag-postgresql-pgvector]
related: [what-is-rag-and-when-pgvector-is-enough, rag-permission-filtering-in-query, spring-ai-chatclient-basics]
quiz:
  question: "Trong luồng RAG của Spring AI, `VectorStore` làm việc gì?"
  options:
    - "Sinh câu trả lời cuối cùng cho người dùng"
    - "Train lại model bằng tài liệu của bạn"
    - "Tự tạo embedding mà không cần model nào"
    - "Lưu embedding của tài liệu và tìm các đoạn giống câu hỏi nhất"
  answer: 3
  why: "`VectorStore` lưu tài liệu cùng embedding và chạy similarity search. Embedding do `EmbeddingModel` tạo; câu trả lời do chat model viết dựa trên các đoạn tìm được."
  wrong:
    - "Câu trả lời do chat model viết; vector store chỉ cung cấp ngữ cảnh."
    - "RAG không train lại model; nó chèn tài liệu vào prompt lúc hỏi."
    - "Vector store không tự tạo embedding; việc đó thuộc về `EmbeddingModel`."
---

## Trả lời ngắn

Nạp tài liệu vào `VectorStore`. Khi có câu hỏi, `QuestionAnswerAdvisor` tìm những đoạn giống câu hỏi nhất rồi chèn vào prompt, để LLM trả lời dựa trên đó.

| Bước | API |
|---|---|
| Nạp tài liệu | `vectorStore.add(documents)` |
| Tìm đoạn liên quan | `similaritySearch(SearchRequest)` |
| Hỏi kèm ngữ cảnh | `ChatClient` + `QuestionAnswerAdvisor` |

**3 ý phải nói:**

1. `VectorStore` lưu và tìm, `EmbeddingModel` tạo vector.
2. Advisor chèn tài liệu tìm được vào prompt.
3. Chỉnh `topK` và `similarityThreshold`.

## 1. Code trông thế nào?

```java
vectorStore.add(documents);                    // nạp một lần

String answer = chatClient.prompt()
    .advisors(QuestionAnswerAdvisor.builder(vectorStore).build())
    .user(question)
    .call()
    .content();
```

`VectorStore` là interface chung; bên dưới có thể là PGvector, Redis, Elasticsearch hay Qdrant.

## 2. Chỉnh kết quả tìm kiếm thế nào?

```java
QuestionAnswerAdvisor.builder(vectorStore)
    .searchRequest(SearchRequest.builder().similarityThreshold(0.8d).topK(6).build())
    .build();
```

`topK`: lấy tối đa bao nhiêu đoạn. `similarityThreshold`: bỏ những đoạn giống dưới ngưỡng.

## 3. `RetrievalAugmentationAdvisor` là gì?

Một advisor RAG chia thành nhiều khối ghép được, ví dụ `VectorStoreDocumentRetriever`. Mặc định, khi không tìm thấy tài liệu nào, nó bảo model không trả lời; đổi bằng `allowEmptyContext(true)`.

## Câu hỏi nối tiếp

- **Không tìm thấy gì thì nên làm gì?** Trả lời "không biết" thay vì để model tự bịa.
- **Lọc theo quyền thế nào?** Lọc ngay trong câu tìm kiếm bằng metadata, không lọc sau khi đã đưa vào prompt.
- **Bẫy:** "RAG là train lại model." Model không đổi; tài liệu chỉ được chèn vào prompt lúc hỏi.
