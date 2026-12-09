# Record sang DLT mất key, mất header, mất lỗi, và có thể không tới nơi

`send(DEAD_LETTER_TOPIC, record.value())` chỉ chép payload. Key mất, nên khi replay, các event của một payment không còn chung một partition. Header gốc (trace id, event id) mất, và không có gì cho biết record từ đâu tới hay vì sao lỗi: người trực chỉ thấy một cục JSON, không có topic, partition, offset hay exception. Lệnh send còn là fire-and-forget: nếu nó lỗi thì listener đã return, offset đã commit, và payment đó không có hoá đơn mà cũng không nằm trong DLT.

Sửa: để Spring làm. `DeadLetterPublishingRecoverer` (hoặc `@RetryableTopic`, vốn dùng nó) giữ key, chép header và thêm `kafka_dlt-original-topic`, `-partition`, `-offset` và `-exception-message`, và nếu publish lỗi thì bước recover cũng lỗi theo. Nếu tự publish, hãy tạo `ProducerRecord` với `record.key()` và header gốc, rồi chờ send xong mới return.
