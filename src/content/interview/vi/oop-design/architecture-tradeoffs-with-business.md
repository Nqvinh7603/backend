---
title: "PM muốn ra MVP sớm hơn một tháng, business coi kiến trúc là chi phí thừa: bạn phản hồi thế nào?"
level: senior
access: pro
order: 370
tags: [architecture, trade-off, communication]
posts: [kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [architectural-drivers-nfr, avoid-overengineering-ddd-clean, architecture-rules-enforcement]
---

## Trả lời ngắn

Đồng ý được, nhưng phải đổi ít nhất một driver khác: phạm vi, mục tiêu chất lượng tạm thời, hoặc nguồn lực (thêm người thường không nhanh hơn trong ngắn hạn). Đưa ra các phương án có hệ quả rõ ràng, nói rõ những thứ không được cắt (bảo mật, không mất tiền/dữ liệu của khách), và ghi lại nợ kỹ thuật có chủ đích kèm kế hoạch trả. Với business, nói kiến trúc bằng ngôn ngữ của họ: rủi ro, chi phí thay đổi, thời gian ra tính năng sau này.

## Giải thích sâu

### Phản hồi yêu cầu ra sớm
1. Xếp tính năng theo giá trị, cắt từ dưới lên; tìm phiên bản "đủ dùng" (thanh toán một cổng thay vì ba, admin bằng script thay vì UI).
2. Giảm chất lượng *có kiểm soát*: chấp nhận chạy một instance, cấu hình thủ công, nhưng có backup và giám sát cơ bản.
3. Ghi nợ kỹ thuật vào backlog với tác động và thời hạn ("trước khi vượt 1.000 đơn/ngày phải làm X").
4. Đưa lựa chọn và rủi ro cho PM quyết định — không tự âm thầm cắt test.

### Vì sao business coi kiến trúc là chi phí thừa
Lợi ích của kiến trúc là thứ *không xảy ra* (sự cố, viết lại) và đến muộn, còn chi phí thấy ngay. Thuyết phục bằng:
- Số liệu: lead time cho tính năng, tần suất incident, thời gian onboarding, chi phí hạ tầng.
- Nối với mục tiêu của họ: "tách module thanh toán giúp thêm cổng mới trong 3 ngày thay vì 3 tuần".
- Làm dần, trong luồng tính năng, không xin "3 tháng refactor".

### Vai trò kiến trúc sư trong team hiện đại
Không phải người vẽ sơ đồ rồi giao xuống. Là người làm rõ driver, đưa phương án và trade-off, ghi quyết định (ADR), viết code ở phần rủi ro nhất, dựng guardrail tự động, và giúp team tự ra quyết định tốt. Kiến trúc là trách nhiệm chung; kiến trúc sư làm cho quyết định tốt trở nên dễ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Dùng tam giác phạm vi, thời gian, chất lượng/nguồn lực để khung câu trả lời.
- Đưa ví dụ cụ thể đã đàm phán và kết quả (cắt gì, nợ gì, đã trả nợ khi nào).
- Senior: phân biệt nợ có chủ đích (thận trọng) và nợ do cẩu thả; chỉ chấp nhận loại đầu.
- **Hiểu lầm thường gặp:** "Thêm người là ra sớm hơn". Luật Brooks: thêm người vào dự án trễ làm nó trễ hơn.
