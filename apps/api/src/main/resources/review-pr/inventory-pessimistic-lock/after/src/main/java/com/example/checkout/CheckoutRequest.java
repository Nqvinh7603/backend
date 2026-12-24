package com.example.checkout;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CheckoutRequest(
        @NotEmpty @Size(max = 50) List<@NotNull @Valid CartLine> lines,
        @NotBlank String paymentToken) {

    public record CartLine(
            @NotBlank String sku,
            @Positive @Max(100) int quantity) { //#ok-3
    }
}
