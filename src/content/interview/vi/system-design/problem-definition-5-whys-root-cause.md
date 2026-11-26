---
title: "Bạn định nghĩa vấn đề và tìm nguyên nhân gốc thế nào (5 Whys, causal diagram)?"
level: junior
access: free
order: 40
tags: [problem-solving, root-cause]
posts: [giai-quyet-van-de-va-trade-off]
related: [slow-service-optimization-order, trade-off-analysis-like-senior]
---

## Trả lời ngắn

Vấn đề là khoảng cách giữa thực tế stakeholder cảm nhận và thực tế họ kỳ vọng, nên trước tiên phải biết vấn đề của ai, hiện tại ra sao, mong muốn là gì, đo bằng gì. Sau đó hỏi "vì sao" lặp lại (5 Whys) để đi từ triệu chứng đến nguyên nhân gốc. Khi một kết quả có nhiều nguyên nhân, dùng causal diagram (cây nguyên nhân) để không bỏ sót nhánh.

## Giải thích sâu

Ví dụ: "API đặt hàng chậm".

1. Vì sao chậm? p99 tăng từ 200 ms lên 3 s lúc 9 giờ sáng.
2. Vì sao? Thread chờ connection pool.
3. Vì sao pool cạn? Query báo cáo chạy chung database, giữ connection lâu.
4. Vì sao chạy chung? Không có read replica cho báo cáo.
5. Vì sao? Báo cáo được thêm sau, không ai review tải.

Nguyên nhân gốc nằm ở quy trình và phân tách tải, không phải "cần server mạnh hơn". 5 Whys cũng dùng cho yêu cầu: "thêm nút export Excel" → vì sao? → kế toán cần đối soát cuối tháng → mục tiêu thật có thể giải bằng báo cáo tự động.

Điểm yếu của 5 Whys là đi một đường thẳng. Causal diagram vẽ mỗi nút là một kết quả, các cạnh là nguyên nhân góp phần: p99 tăng có thể do pool cạn **và** GC pause **và** một dependency chậm. Mỗi nhánh cần dữ liệu chứng minh (metric, trace, log), không đoán.

Với sự cố đang diễn ra, tách hai pha: giảm thiệt hại ngay (rollback, tắt feature flag, scale tạm, chặn traffic xấu), rồi mới làm root cause analysis bình tĩnh và postmortem không đổ lỗi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Mỗi câu "vì sao" phải dựa vào bằng chứng; dừng khi tới thứ mình có thể sửa và ngăn tái diễn.
- Ý ghi điểm: phân biệt triệu chứng, nguyên nhân trực tiếp và nguyên nhân gốc.
- Nối tiếp: "Khi đang có incident bạn có làm 5 Whys không?" — không, mitigate trước, phân tích sau.
- **Hiểu lầm thường gặp:** phải hỏi đúng 5 lần. Con số chỉ là gợi ý; có khi 3 lần là đủ, có khi cần nhiều nhánh.
