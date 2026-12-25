---
title: "How do you build RAG with Spring AI? What do VectorStore and QuestionAnswerAdvisor do?"
level: mid
access: pro
order: 830
subtopic: spring-ai
tags: [spring-ai, rag, vector-store]
posts: [rag-postgresql-pgvector]
related: [what-is-rag-and-when-pgvector-is-enough, rag-permission-filtering-in-query, spring-ai-chatclient-basics]
quiz:
  question: "In a Spring AI RAG flow, what does the `VectorStore` do?"
  options:
    - "It writes the final answer for the user"
    - "It retrains the model on your documents"
    - "It creates embeddings itself, with no model"
    - "It stores document embeddings and finds the chunks closest to the question"
  answer: 3
  why: "A `VectorStore` stores documents with their embeddings and runs similarity search. The `EmbeddingModel` creates the embeddings; the chat model writes the answer from the chunks that were found."
  wrong:
    - "The chat model writes the answer; the vector store only supplies context."
    - "RAG does not retrain the model; it inserts documents into the prompt at question time."
    - "A vector store does not create embeddings; that is the `EmbeddingModel`'s job."
---

## Short answer

Load your documents into a `VectorStore`. When a question arrives, `QuestionAnswerAdvisor` finds the chunks closest to it and inserts them into the prompt, so the LLM answers from them.

| Step | API |
|---|---|
| Load documents | `vectorStore.add(documents)` |
| Find related chunks | `similaritySearch(SearchRequest)` |
| Ask with context | `ChatClient` + `QuestionAnswerAdvisor` |

**3 points to say:**

1. `VectorStore` stores and searches; `EmbeddingModel` makes the vectors.
2. The advisor inserts the found documents into the prompt.
3. Tune `topK` and `similarityThreshold`.

## 1. What does the code look like?

```java
vectorStore.add(documents);                    // load once

String answer = chatClient.prompt()
    .advisors(QuestionAnswerAdvisor.builder(vectorStore).build())
    .user(question)
    .call()
    .content();
```

`VectorStore` is a common interface; underneath it can be PGvector, Redis, Elasticsearch or Qdrant.

## 2. How do you tune the search?

```java
QuestionAnswerAdvisor.builder(vectorStore)
    .searchRequest(SearchRequest.builder().similarityThreshold(0.8d).topK(6).build())
    .build();
```

`topK`: how many chunks to take at most. `similarityThreshold`: drop chunks below that similarity.

## 3. What is `RetrievalAugmentationAdvisor`?

A RAG advisor built from pluggable blocks, such as `VectorStoreDocumentRetriever`. By default, when no document is found, it tells the model not to answer; change that with `allowEmptyContext(true)`.

## Follow-up questions

- **What should happen when nothing is found?** Answer "I don't know" instead of letting the model make something up.
- **How do you filter by permission?** Filter inside the search using metadata, not after the text is already in the prompt.
- **Trap:** "RAG retrains the model." The model does not change; documents are only inserted into the prompt at question time.
