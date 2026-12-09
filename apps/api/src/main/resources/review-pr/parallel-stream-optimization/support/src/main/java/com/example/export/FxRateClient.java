package com.example.export;

import java.math.BigDecimal;
import java.util.Date;

/** Blocking HTTP client for the treasury FX service (about 40 ms per call). */
public interface FxRateClient {

    BigDecimal rateToVnd(String currency, Date at);
}
