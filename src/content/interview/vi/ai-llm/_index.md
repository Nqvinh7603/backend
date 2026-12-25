---
title: "AI & LLM"
description: "Gọi LLM từ backend, chi phí và độ trễ, prompt injection, duyệt code AI viết, RAG với pgvector, tìm kiếm lai, observability và đánh giá output LLM, tool calling, agent và codebase cho AI agent."
order: 175
concise: true
subtopics:
  - id: basics
    tier: extended
    title: "LLM cơ bản cho backend"
    description: "Function calling, RAG, prompt injection và ước lượng chi phí token."
  - id: llm-calls
    tier: extended
    title: "Gọi LLM trong production"
    description: "Timeout, streaming, provider sập và giảm p99."
  - id: cost-observability
    tier: extended
    title: "Chi phí và đo đạc"
    description: "Đo gì, prompt caching, hoá đơn tăng vọt và PII trong log."
  - id: agents-tools
    tier: extended
    title: "Tool của agent"
    description: "Tool idempotent và phân quyền tool theo least privilege."
  - id: rag-search
    tier: extended
    title: "Tìm kiếm cho RAG"
    description: "Hybrid search, PostgreSQL hay Elasticsearch, lọc quyền trong truy vấn."
  - id: testing-llm
    tier: extended
    title: "Kiểm thử tính năng LLM"
    description: "Test output tự do, LLM-as-judge và chặn regression prompt trong CI."
  - id: ai-written-code
    tier: extended
    title: "Làm việc với code AI viết"
    description: "Kiểm chứng gợi ý của AI, duyệt PR của agent, test AI viết, refactor sai và quy ước cho agent."
  - id: spring-ai
    tier: extended
    title: "Spring AI"
    description: "ChatClient, chat memory, RAG với VectorStore, tool calling bằng @Tool và MCP."
---
