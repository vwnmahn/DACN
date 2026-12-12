package com.example.dacn.dto.response;

import java.time.LocalDateTime;

public record OrderReviewResponse(
        Long id,
        Long orderId,
        Integer rating,
        String note,
        LocalDateTime createdAt
) {}
