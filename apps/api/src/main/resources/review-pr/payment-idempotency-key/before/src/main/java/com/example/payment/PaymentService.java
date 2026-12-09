package com.example.payment;

import org.springframework.stereotype.Service;

@Service
public class PaymentService {

    private final PaymentGateway paymentGateway;
    private final PaymentRepository paymentRepository;

    public PaymentService(PaymentGateway paymentGateway, PaymentRepository paymentRepository) {
        this.paymentGateway = paymentGateway;
        this.paymentRepository = paymentRepository;
    }

    public PaymentResponse pay(long userId, PaymentRequest request) {
        ChargeResult charge = paymentGateway.charge(request.cardToken(), request.amount(), request.currency());
        Payment payment = paymentRepository.save(
                new Payment(userId, request.amount(), request.currency(), charge.chargeId()));
        return PaymentResponse.from(payment);
    }
}
