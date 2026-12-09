package com.example.payment;

import java.math.BigDecimal;

public interface PaymentGateway {

    ChargeResult charge(String cardToken, BigDecimal amount, String currency);
}
