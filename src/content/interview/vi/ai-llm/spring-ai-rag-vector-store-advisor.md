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

Nạp tài liệu vào `VectorStore`. Khi có câu hỏi, `QuestionAnswerAdvisor` tìm những đoạn giống nhất rồi chèn vào prompt, để LLM trả lời dựa trên đó.

| Bước | API |
|---|---|
| Nạp tài liệu | `vectorStore.add(documents)` |
| Tìm đoạn liên quan | `similaritySearch(SearchRequest)` |
| Hỏi kèm ngữ cảnh | `ChatClient` + `QuestionAnswerAdvisor` |

**3 ý phải nói:**

1. `VectorStore` lưu và tìm, `EmbeddingModel` tạo vector.
2. Advisor chèn tài liệu tìm được vào prompt.
3. Chỉnh `topK` và `similarityThreshold`.

## 1. Nạp tài liệu và hỏi đáp với QuestionAnswerAdvisor

Dòng `add` bên dưới chạy trước, lúc chưa ai hỏi gì. `VectorStore` nhờ `EmbeddingModel` đổi từng đoạn tài liệu thành vector (embedding) rồi lưu lại.

```java
vectorStore.add(documents);                    // nạp một lần

String answer = chatClient.prompt()
    .advisors(QuestionAnswerAdvisor.builder(vectorStore).build())
    .user(question)
    .call()
    .content();
```

Lúc có câu hỏi, câu hỏi cũng được đổi thành vector để tìm các đoạn gần nhất. Advisor chèn chúng vào prompt, chat model đọc rồi viết câu trả lời. `VectorStore` là interface, bên dưới là PGvector, Redis, Elasticsearch hay Qdrant thì đoạn code này vẫn vậy.

## 2. Chỉnh `topK` và `similarityThreshold`

Bot trả lời lạc đề thì in các đoạn tìm được ra log trước khi đổ lỗi cho model. Thiếu đoạn đúng thì tăng `topK`, số đoạn lấy tối đa. Lẫn nhiều đoạn không liên quan thì tăng `similarityThreshold` để bỏ những đoạn giống dưới ngưỡng.

```java
QuestionAnswerAdvisor.builder(vectorStore)
    .searchRequest(SearchRequest.builder().similarityThreshold(0.8d).topK(6).build())
    .build();
```

Ngưỡng cao quá thì có câu không tìm được đoạn nào, nên thử với câu hỏi thật rồi hãy chốt.

## 3. Tuỳ biến từng bước RAG với RetrievalAugmentationAdvisor

`RetrievalAugmentationAdvisor` cho bạn thay từng phần, ví dụ `VectorStoreDocumentRetriever` lo việc tìm. Không tìm thấy tài liệu nào thì mặc định nó dặn model đừng trả lời; đổi bằng `allowEmptyContext(true)` trên `ContextualQueryAugmenter`. Mới làm thì `QuestionAnswerAdvisor` là đủ.

## Câu hỏi nối tiếp

- **Không tìm thấy gì thì nên làm gì?** Trả lời "không biết", đừng để model tự bịa.
- **Lọc theo quyền thế nào?** Lọc bằng metadata ngay trong câu tìm kiếm, trước khi đoạn nào vào prompt.
- **Bẫy:** Nói RAG là train lại model. Model không đổi gì cả; sửa tài liệu mà quên nạp lại thì bot vẫn trả lời theo bản cũ.
