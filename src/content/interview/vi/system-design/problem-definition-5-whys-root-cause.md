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

Vấn đề là **khoảng cách giữa thực tế và kỳ vọng** của stakeholder, nên trước tiên phải biết: **vấn đề của ai, hiện tại ra sao, mong muốn là gì, đo bằng gì**. Rồi hỏi **"vì sao" lặp lại** (5 Whys) để đi từ triệu chứng tới nguyên nhân gốc. Kết quả có nhiều nguyên nhân thì dùng **causal diagram** (cây nguyên nhân) để không bỏ sót nhánh.

## 1. 5 Whys trông thế nào?

Ví dụ "API đặt hàng chậm":

1. Vì sao chậm? p99 tăng từ 200 ms lên 3 s lúc 9 giờ sáng.
2. Vì sao? Thread chờ connection pool.
3. Vì sao pool cạn? Query báo cáo chạy chung DB, giữ connection lâu.
4. Vì sao chạy chung? Không có read replica cho báo cáo.
5. Vì sao? Báo cáo thêm sau, không ai review tải.

Nguyên nhân gốc nằm ở **quy trình và phân tách tải**, không phải "cần server mạnh hơn".

## 2. Dùng 5 Whys cho yêu cầu được không?

- Được: "thêm nút export Excel" → vì sao? → kế toán cần đối soát cuối tháng.
- Mục tiêu thật có thể giải bằng **báo cáo tự động**.

## 3. Khi nào cần causal diagram?

- 5 Whys đi **một đường thẳng**.
- Causal diagram: mỗi nút là một kết quả, cạnh là nguyên nhân góp phần. p99 tăng có thể do pool cạn **và** GC pause **và** dependency chậm.
- Mỗi nhánh cần **bằng chứng** (metric, trace, log), không đoán.

## 4. Đang có sự cố thì sao?

- Tách hai pha: **giảm thiệt hại ngay** (rollback, tắt flag, scale tạm, chặn traffic xấu).
- Sau đó mới **root cause analysis** bình tĩnh và postmortem không đổ lỗi.

## Tóm tắt

- Định nghĩa vấn đề: của ai, hiện tại, mong muốn, đo bằng gì.
- 5 Whys từ triệu chứng tới gốc, mỗi bước có bằng chứng.
- Nhiều nguyên nhân thì vẽ cây nguyên nhân.
- Sự cố: mitigate trước, phân tích sau.

## Câu hỏi nối tiếp

- **Dừng hỏi "vì sao" khi nào?** Khi tới thứ mình sửa được và ngăn tái diễn.
- **Phân biệt các loại nguyên nhân?** Triệu chứng, nguyên nhân trực tiếp, nguyên nhân gốc.
- **Bẫy:** "Phải hỏi đúng 5 lần." Con số chỉ là gợi ý; có khi 3 lần là đủ, có khi cần nhiều nhánh.

::::deep[Bốn câu định nghĩa vấn đề áp vào ví dụ]
- **Của ai?** Người mua hàng lúc 9 giờ sáng, và đội vận hành bị gọi dậy.
- **Hiện tại?** p99 đặt hàng 3 s trong khung 9:00–9:30.
- **Mong muốn?** p99 < 300 ms cả khung cao điểm.
- **Đo bằng gì?** Histogram latency `POST /orders` và `hikaricp_connections_pending`.

Có bốn câu này thì "API chậm" trở thành một vấn đề kiểm chứng được: sau khi tách báo cáo sang replica, nhìn đúng hai metric đó để biết đã xong chưa.
::::
