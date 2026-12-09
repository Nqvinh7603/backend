# `REQUIRES_NEW` bị bỏ qua vì gọi qua `this`

`@Transactional` chỉ có tác dụng khi lời gọi đi qua proxy của Spring. `approve` gọi `audit(...)`, tức `this.audit(...)`, gọi thẳng vào object thật nên `REQUIRES_NEW` không được áp dụng và `save` chạy trong transaction của `approve`. Admin duyệt refund đã duyệt rồi: `refund.approve` ném lỗi, dòng `FAILED` được insert, `throw e`, rollback xoá luôn dòng audit đó. Bảng audit chỉ còn các lần thành công, ngược với thứ đối soát cần.

Sửa: chuyển `audit` sang một bean riêng (`RefundAuditWriter`) để lời gọi đi qua proxy. Chỉ ghi `FAILED` bằng `REQUIRES_NEW`; ghi `APPROVED` trong transaction chính để nó commit cùng refund. `REQUIRES_NEW` cần thêm connection thứ hai trong lúc connection đầu vẫn bị giữ, nên pool phải đủ lớn.
