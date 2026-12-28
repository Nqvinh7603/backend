---
status: hidden
title: "When would you choose gRPC or GraphQL over REST?"
level: senior
access: pro
order: 370
subtopic: protocols
tier: extended
tags: [grpc, graphql, rest, protobuf]
posts: [giao-tiep-dong-bo-rest-grpc-http2, thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http2-http3-vs-http1, l4-vs-l7-load-balancer, rest-api-versioning-breaking-changes]
quiz:
  question: "A team picks GraphQL for its mobile and web apps. What is the most common server-side performance risk?"
  options:
    - "N+1 queries in resolvers; counter it with DataLoader and query cost limits"
    - "Each field needs its own HTTP round trip from client to server"
    - "Binary Protobuf payloads are hard for browsers to parse"
    - "The server always returns every field, even ones the client did not select"
  answer: 0
  why: "Nested resolvers easily hit the DB once per item (N+1), so batch with DataLoader. GraphQL lets clients pick fields in one round trip, so those two options state the opposite."
  wrong:
    - "The opposite: one GraphQL query fetches many fields and resources in a single round trip."
    - "Binary Protobuf belongs to gRPC. GraphQL normally returns JSON over HTTP, which browsers read fine."
    - "GraphQL returns only the fields the client selects. Over-fetching is the REST problem GraphQL was made to solve."
---

## Short answer

Default to REST, above all for public APIs. Use gRPC when internal services call each other a lot, and GraphQL when many kinds of clients need differently shaped data.

```mermaid
flowchart TD
  Q{"who calls the API?"} -->|"browser, partners"| R["REST + JSON"]
  Q -->|"internal services"| G["gRPC"]
  Q -->|"many clients, complex UI"| GQ["GraphQL"]
  R -->|"mobile needs 5 APIs"| B["BFF aggregates"]
```

**3 points to say:**

1. REST is simple and uses HTTP caching.
2. gRPC is small, fast and strictly typed.
3. GraphQL must guard against N+1.

## 1. REST for partners, gRPC between internal services

A partner looking up an order needs nothing more than `GET /orders/42`. They can try it with `curl`, and a `Cache-Control` header makes the response cacheable. Describing the API in OpenAPI is optional, so the docs can drift from the code if nobody checks them.

When `order-service` calls `inventory-service`, the company owns both ends and gRPC pays off. The `.proto` file is required and generates code for both sides, and the binary payload is usually smaller than JSON. In return you lose HTTP caching, payloads are hard to read while debugging, and you need an L7 load balancer because HTTP/2 connections live long.

## 2. A new Protobuf field needs a new number

```protobuf
message Order {
  int64 id = 1;
  reserved 3;            // removed field: never reuse the number
  string currency = 4;   // new field: new number, old clients ignore it
}
```

The data on the wire carries field numbers and leaves the names out. An old client that meets the unknown number 4 skips it. If you reused number 3 for another field, old clients could read the new value with the old meaning, so mark removed numbers as `reserved`.

## 3. BFF or GraphQL when a mobile screen calls 5 APIs

If only a few screens have this problem, write a BFF (Backend for Frontend): one endpoint that calls the 5 APIs and returns exactly what the screen needs. It is simple and keeps HTTP caching.

GraphQL is worth it when many screens across many clients each need their own set of fields. The server then has to batch lookups with DataLoader to avoid N+1, and limit query depth and cost.

## Follow-up questions

- **What is a common architecture?** REST or GraphQL outside, gRPC inside.
- **What matters besides benchmarks?** The team's skills, the tools at hand and how easy it is to debug.
- **Trap:** Moving every REST call to gRPC to cut latency is rarely worth the work. If most of the time is spent in the DB, users will barely notice.
