package com.example.payment;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

    private final PaymentGateway paymentGateway;
    private final PaymentRepository paymentRepository;
    private final IdempotencyRecordRepository idempotencyRecordRepository;
    private final ObjectMapper objectMapper;

    public PaymentService(PaymentGateway paymentGateway, PaymentRepository paymentRepository,
                          IdempotencyRecordRepository idempotencyRecordRepository, ObjectMapper objectMapper) {
        this.paymentGateway = paymentGateway;
        this.paymentRepository = paymentRepository;
        this.idempotencyRecordRepository = idempotencyRecordRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional //#charge-in-transaction
    public PaymentResponse pay(long userId, String idempotencyKey, PaymentRequest request) {
        Optional<IdempotencyRecord> previous = idempotencyRecordRepository.findByIdempotencyKey(idempotencyKey); //#key-not-scoped
        if (previous.isPresent()) {
            log.info("Replaying stored payment response for idempotency key {}", idempotencyKey);
            return readResponse(previous.get()); //#request-mismatch
        }

        ChargeResult charge = paymentGateway.charge(request.cardToken(), request.amount(), request.currency()); //#+charge-in-transaction
        Payment payment = paymentRepository.save(
                new Payment(userId, request.amount(), request.currency(), charge.chargeId()));
        PaymentResponse response = PaymentResponse.from(payment); //#ok-1

        idempotencyRecordRepository.save(new IdempotencyRecord(idempotencyKey, writeResponse(response))); //#check-then-insert
        return response;
    }

    private PaymentResponse readResponse(IdempotencyRecord record) {
        try {
            return objectMapper.readValue(record.getResponseBody(), PaymentResponse.class);
        } catch (JsonProcessingException e) { //#ok-2
            throw new IllegalStateException("Unreadable idempotency record " + record.getId(), e); //#ok-2
        } //#ok-2
    }

    private String writeResponse(PaymentResponse response) {
        try {
            return objectMapper.writeValueAsString(response);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize payment " + response.paymentId(), e);
        }
    }
}
