---
title: "When would you choose gRPC or GraphQL over REST?"
level: senior
access: pro
order: 200
tags: [grpc, graphql, rest, protobuf]
posts: [giao-tiep-dong-bo-rest-grpc-http2, thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http2-http3-vs-http1, l4-vs-l7-load-balancer, rest-api-versioning-breaking-changes]
---

## Short answer

REST + JSON is the default for public and browser-facing APIs: simple, easy to debug, and it leverages HTTP caching. gRPC (Protobuf over HTTP/2) fits internal service-to-service calls: small payloads, speed, strictly typed contracts, multi-language code generation, streaming. GraphQL fits when several client types (mobile, web) need differently shaped data from many sources — the client picks fields, one round trip instead of many.

## Deep dive

### JSON vs Protobuf
JSON is self-describing text, human-readable, schema optional. Protobuf is binary, based on numeric tags in a `.proto` file — typically 3–10× smaller and faster to parse, but not human-readable and it requires the schema.

### Evolving Protobuf without breaking old clients
```protobuf
message Order {
  int64 id = 1;
  string status = 2;
  reserved 3;            // removed field: never reuse the number
  string currency = 4;   // new field: new tag, old clients ignore it
}
```
Rules: only add fields with new tags, never change a tag number or type, and `reserve` both the number and name when removing. Enforce with `buf breaking` in CI.

### Comparison
| | REST | gRPC | GraphQL |
|---|---|---|---|
| Fits | Public APIs, browsers | Service-to-service | Many clients, complex UIs |
| Contract | OpenAPI (optional) | `.proto` required | Schema required |
| Caching | Natural HTTP caching | None | Hard (usually POST) |
| Streaming | Separate SSE/WebSocket | Built-in bidirectional | Subscriptions |
| Risks | Over/under-fetching | Needs L7 LB, awkward from browsers | Resolver N+1, expensive queries |

### A mobile screen needs 5 API calls
Options: a **BFF** (Backend for Frontend) that fans out the 5 internal calls in parallel behind one screen-optimised endpoint; or **GraphQL** if many screens/clients share the problem. A BFF is simpler and keeps HTTP caching; GraphQL is more flexible but needs DataLoader against N+1 and query depth/cost limits.

## Tips & follow-ups

- Common architecture: REST/GraphQL at the edge, gRPC inside, with the gateway translating (gRPC-JSON transcoding).
- Senior point: decide on team and ecosystem (tooling, observability, debugging skills), not just benchmarks.
- gRPC needs a deadline on every call; without one the default is to wait forever.
- **Common misconception:** gRPC is always faster than REST, so replace everything. With small payloads and DB-dominated latency the gain is negligible next to the added operational cost.
