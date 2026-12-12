package com.example.dacn.dto.response;

import java.time.LocalDateTime;

public record AdminRestaurantReviewResponse(
        Long id,
        String restaurantName,
        String customerName,
        Long orderId,
        Integer rating,
        String note,
        LocalDateTime createdAt
) {}
