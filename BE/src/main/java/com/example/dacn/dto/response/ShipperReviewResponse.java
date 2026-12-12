package com.example.dacn.dto.response;

import java.time.LocalDateTime;

public record ShipperReviewResponse(
        Long id,
        Long orderId,
        Long shipperId,
        String shipperName,
        Integer rating,
        String comment,
        LocalDateTime createdAt
) {}
