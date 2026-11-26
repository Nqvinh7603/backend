---
title: "Làm sao giữ quy tắc kiến trúc khi team lớn lên? Conway's law ảnh hưởng thế nào?"
level: senior
access: pro
order: 340
tags: [architecture, archunit, conways-law]
posts: [kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [hexagonal-ports-and-adapters, layered-architecture-entity-dto, architecture-tradeoffs-with-business]
---

## Trả lời ngắn

Biến quy tắc thành test tự động chạy trong CI thay vì dựa vào trí nhớ và code review: ArchUnit (hoặc Spring Modulith `verify()`) kiểm tra chiều phụ thuộc, vòng lặp package, quy ước đặt tên. Kết hợp với cấu trúc build (Maven/Gradle module tách riêng domain không có dependency JPA), ADR ghi lại lý do quyết định, và ownership rõ. Conway's law: hệ thống sẽ phản chiếu cấu trúc giao tiếp của tổ chức, nên ranh giới module nên khớp ranh giới đội.

## Giải thích sâu

```java
@AnalyzeClasses(packages = "com.shop")
class ArchitectureTest {
    @ArchTest static final ArchRule domainIsPure = noClasses()
        .that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "jakarta.persistence..");

    @ArchTest static final ArchRule noCycles =
        slices().matching("com.shop.(*)..").should().beFreeOfCycles();
}
```

### Các lớp bảo vệ, từ mạnh tới yếu
1. **Compiler/build**: module Gradle `domain` không khai báo dependency Spring/JPA — vi phạm là không compile được.
2. **Visibility**: package-private + Java module `exports` giấu implementation.
3. **Test kiến trúc** (ArchUnit, Spring Modulith) trong CI.
4. **Lint/Sonar**, template project, code review checklist.
5. **Tài liệu**: ADR (Architecture Decision Record) — bối cảnh, quyết định, hệ quả — để người mới hiểu *vì sao*, không chỉ *cái gì*.

Với codebase cũ đã có vi phạm: dùng `FreezingArchRule` để đóng băng vi phạm hiện có, chỉ chặn vi phạm mới, rồi giảm dần.

### Conway's law trong thực tế
- Ba đội cùng sửa một module → ranh giới mờ, merge conflict, phối hợp chậm. Hai đội phải họp mỗi thay đổi API → ranh giới đang sai chỗ.
- "Inverse Conway maneuver": tổ chức đội theo kiến trúc mong muốn (đội theo bounded context) để hệ thống tự hình thành đúng hướng.
- Đừng tách microservice nhiều hơn số đội có thể sở hữu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Quy tắc nào không tự động hoá được thì sẽ trôi — nói được điều này cho thấy kinh nghiệm thật.
- Fitness function (Building Evolutionary Architectures): kiểm tra tự động cả đặc tính phi chức năng như latency, kích thước bundle.
- Senior: nêu cách đưa quy tắc vào mà không chặn team (freeze, cảnh báo trước, chặn sau).
- **Hiểu lầm thường gặp:** "Có tài liệu kiến trúc là đủ". Tài liệu không chặn được ai merge một import sai.
