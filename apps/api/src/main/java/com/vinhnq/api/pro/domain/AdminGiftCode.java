package com.vinhnq.api.pro.domain;

/** A gift code with its redemption counts, for the admin table. */
public record AdminGiftCode(GiftCode code, GiftStats stats) {
}
