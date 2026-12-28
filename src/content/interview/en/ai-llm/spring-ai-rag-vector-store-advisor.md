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

Load your documents into a `VectorStore`. When a question arrives, `QuestionAnswerAdvisor` finds the closest chunks and inserts them into the prompt, so the LLM answers from them.

| Step | API |
|---|---|
| Load documents | `vectorStore.add(documents)` |
| Find related chunks | `similaritySearch(SearchRequest)` |
| Ask with context | `ChatClient` + `QuestionAnswerAdvisor` |

**3 points to say:**

1. `VectorStore` stores and searches; `EmbeddingModel` makes the vectors.
2. The advisor inserts the found documents into the prompt.
3. Tune `topK` and `similarityThreshold`.

## 1. Load documents and answer with QuestionAnswerAdvisor

The `add` line below runs first, before anyone has asked anything. `VectorStore` has the `EmbeddingModel` turn each chunk into a vector (an embedding), then stores it.

```java
vectorStore.add(documents);                    // load once

String answer = chatClient.prompt()
    .advisors(QuestionAnswerAdvisor.builder(vectorStore).build())
    .user(question)
    .call()
    .content();
```

When a question comes in, it is turned into a vector too, to find the nearest chunks. The advisor inserts them into the prompt, and the chat model reads it and writes the answer. `VectorStore` is an interface, so this code stays the same on PGvector, Redis, Elasticsearch or Qdrant.

## 2. Tune `topK` and `similarityThreshold`

When the bot goes off topic, log the chunks that were found before blaming the model. If the right one is missing, raise `topK`, the maximum number of chunks to take. If many are unrelated, raise `similarityThreshold` to drop chunks below that similarity.

```java
QuestionAnswerAdvisor.builder(vectorStore)
    .searchRequest(SearchRequest.builder().similarityThreshold(0.8d).topK(6).build())
    .build();
```

Set it too high and some questions find nothing at all, so try real questions before settling on a value.

## 3. Customize each RAG step with RetrievalAugmentationAdvisor

`RetrievalAugmentationAdvisor` lets you swap each part, for example `VectorStoreDocumentRetriever` for the search. When no document is found, by default it tells the model not to answer; change that with `allowEmptyContext(true)` on `ContextualQueryAugmenter`. For a first version, `QuestionAnswerAdvisor` is enough.

## Follow-up questions

- **What should happen when nothing is found?** Answer "I don't know" and don't let the model make something up.
- **How do you filter by permission?** With metadata inside the search itself, before any chunk reaches the prompt.
- **Trap:** Saying RAG retrains the model. The model doesn't change at all; edit a document and forget to load it again, and the bot keeps answering from the old version.
