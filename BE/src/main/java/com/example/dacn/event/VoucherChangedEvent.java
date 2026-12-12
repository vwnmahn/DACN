package com.example.dacn.event;

import java.time.LocalDateTime;

public record VoucherChangedEvent(Type type, Long voucherId, Long accountId,
        Long orderId, LocalDateTime changedAt) {
    public enum Type { CREATED, UPDATED, STATUS_CHANGED, APPLIED, RELEASED }
}
