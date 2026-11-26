---
title: "Bounded context là gì? Hai bounded context giao tiếp thế nào mà không dính chặt?"
level: senior
access: pro
order: 330
tags: [ddd, bounded-context, integration]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, adapter-pattern-vs-facade-decorator, spring-eventlistener-vs-transactional]
---

## Trả lời ngắn

Bounded context là ranh giới mà trong đó một mô hình và ngôn ngữ chung (ubiquitous language) có nghĩa nhất quán. "Product" ở Catalog (mô tả, ảnh), Inventory (số lượng tồn theo kho) và Billing (giá, thuế) là ba khái niệm khác nhau; ép thành một class `Product` khổng lồ là nguồn coupling. Hai context giao tiếp qua hợp đồng hẹp: API công khai hoặc event tích hợp, có anti-corruption layer dịch mô hình bên kia sang mô hình của mình, không chia sẻ bảng DB hay entity.

## Giải thích sâu

### Cách tích hợp
- **Đồng bộ (REST/gRPC)**: context A gọi API của B; A có một ACL/adapter dịch DTO của B sang khái niệm của A. Đơn giản, nhưng coupling về thời gian (B chết thì A chết).
- **Bất đồng bộ (event)**: B phát `OrderPlaced` (integration event, schema có version, chỉ chứa dữ liệu cần thiết), A tiêu thụ và lưu bản sao cục bộ cần dùng. Coupling lỏng, chịu lỗi tốt, đổi lại nhất quán cuối cùng.
- Dùng outbox để phát event cùng transaction với thay đổi dữ liệu.

### Context map — mối quan hệ giữa các đội
| Quan hệ | Ý nghĩa |
|---|---|
| Customer/Supplier | Upstream lắng nghe nhu cầu downstream |
| Conformist | Downstream chấp nhận mô hình upstream (thường với hệ ngoài lớn) |
| Anti-corruption layer | Downstream dịch để tự bảo vệ |
| Open host service / Published language | Upstream cung cấp API/schema chuẩn cho nhiều client |
| Shared kernel | Chia sẻ một phần mô hình nhỏ, phải phối hợp chặt |

### Không nên
Chia sẻ database (bảng của context khác trở thành API ngầm không ai dám đổi); dùng chung thư viện entity giữa các service; event chứa cả entity nội bộ.

Bounded context là ứng viên tự nhiên cho ranh giới module hoặc microservice, nhưng một context không bắt buộc là một service — monolith module hoá (Spring Modulith) với mỗi context một module là bước đầu tốt.

## Mẹo trả lời / Câu hỏi nối tiếp

- Phân biệt domain event (trong context) và integration event (hợp đồng công khai giữa các context).
- Cách tìm ranh giới: event storming, nơi từ ngữ đổi nghĩa, cấu trúc đội (Conway).
- Senior: nêu chiến lược tiến hoá schema event (thêm field tuỳ chọn, schema registry, consumer chịu được field lạ).
- **Hiểu lầm thường gặp:** "Một bounded context = một microservice". Nó là ranh giới mô hình; triển khai có thể là module trong monolith.
