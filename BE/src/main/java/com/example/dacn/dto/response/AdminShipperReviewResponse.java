package com.example.dacn.dto.response;

import java.time.LocalDateTime;

public record AdminShipperReviewResponse(
        Long id,
        Long shipperId,
        String shipperName,
        String customerName,
        Long orderId,
        Integer rating,
        String comment,
        LocalDateTime createdAt
) {}
