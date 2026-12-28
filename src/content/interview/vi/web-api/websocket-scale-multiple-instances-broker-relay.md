---
title: "Scale WebSocket ra nhiều instance thế nào? Simple broker khác broker relay ra sao?"
level: senior
access: pro_only
order: 360
subtopic: protocols
tier: extended
tags: [websocket, stomp, scaling]
posts: [giao-tiep-realtime-va-message-broker]
related: [spring-websocket-stomp-how-it-works, realtime-push-websocket-sse, http-vs-websocket]
quiz:
  question: "App chat dùng simple broker của Spring, chạy 2 instance sau load balancer. User A nối vào instance 1, user B vào instance 2, cùng subscribe `/topic/room1`. A gửi tin thì B có nhận không?"
  options:
    - "Có: load balancer tự phát tin sang instance 2"
    - "Có: simple broker tự đồng bộ giữa các instance"
    - "Có, nhưng chậm vài giây"
    - "Không: simple broker của instance 1 chỉ biết subscriber của chính nó"
  answer: 3
  why: "Simple broker giữ subscription trong RAM của từng instance và không phù hợp cho cluster. Tin của A được xử lý ở instance 1, nơi không có subscription nào của B."
  wrong:
    - "Load balancer chỉ chia kết nối; nó không hiểu và không phát lại tin STOMP."
    - "Simple broker không có cơ chế đồng bộ nào giữa các instance."
    - "Tin không bao giờ đến instance 2, chờ thêm vài giây cũng vậy."
---

## Trả lời ngắn

Simple broker giữ subscription trong RAM từng instance nên tin không sang được instance khác. Chạy nhiều instance thì dùng broker relay, chuyển tin qua broker ngoài.

| | Simple broker | Broker relay |
|---|---|---|
| Chạy ở | RAM của app | Broker ngoài |
| Nhiều instance | Không | Có |
| Tính năng STOMP | Một phần | Đầy đủ |

**3 ý phải nói:**

1. Simple broker chỉ hợp một instance.
2. Nhiều instance: relay sang RabbitMQ hoặc ActiveMQ.
3. Client tự reconnect khi instance tắt.

## 1. Simple broker chỉ gửi tin cho client của chính instance đó

An và Bình cùng mở phòng chat `/topic/room1`, nhưng load balancer đưa An vào instance 1, Bình vào instance 2. An gửi tin, instance 1 tra subscriber trong RAM của nó và không thấy Bình. Bình không nhận được gì, log không báo lỗi.

## 2. Broker relay chuyển tin qua RabbitMQ tới mọi instance

```java
public void configureMessageBroker(MessageBrokerRegistry registry) {
    registry.enableStompBrokerRelay("/topic", "/queue");
    registry.setApplicationDestinationPrefixes("/app");
}
```

Mỗi instance mở kết nối TCP tới broker (mặc định `127.0.0.1:61613`), chuyển cả subscription lẫn tin nhắn lên đó. Broker biết Bình subscribe qua instance 2 nên gửi tin về đó.

RabbitMQ phải bật plugin `rabbitmq_stomp`, app cần thư viện `reactor-netty`. Broker ngừng thì chat cũng ngừng.

## 3. Tin gửi tới `/user/...` khi user nối ở instance khác

Mỗi instance chỉ biết user nối vào nó, nên tin riêng cho Bình gửi từ instance 1 có thể không tìm ra người nhận. Gọi `setUserDestinationBroadcast(...)` trên cấu hình relay, kèm một topic chung, để instance khác thử gửi.

## 4. Dùng Redis pub/sub khi không có STOMP

Mỗi instance subscribe một kênh Redis chung, nhận tin rồi đẩy cho client của mình. Redis pub/sub không lưu tin, nên cần giữ thì ghi DB trước.

## Câu hỏi nối tiếp

- **Deploy bản mới thì kết nối cũ ra sao?** Bị đóng. Client phải kết nối và subscribe lại.
- **Một instance giữ được bao nhiêu kết nối?** Tuỳ RAM và giới hạn file descriptor; phải load test mới biết.
- **Bẫy:** Bật sticky session rồi coi như đã scale xong. An và Bình vẫn ở hai instance, vẫn không thấy tin nhau.
