package com.example.dacn.dto.response;

import com.example.dacn.entity.VoucherUsageStatus;
import java.time.LocalDateTime;

public record AdminVoucherUsageResponse(Long id, Long voucherId, String voucherCode,
        Long accountId, Long orderId, VoucherUsageStatus status,
        LocalDateTime reservedAt, LocalDateTime appliedAt, LocalDateTime releasedAt) {
}
