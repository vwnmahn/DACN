package com.example.dacn.event;

import java.time.LocalDateTime;

public record ReviewCreatedEvent(
        Type type,
        ReviewType reviewType,
        Long reviewId,
        Long orderId,
        LocalDateTime changedAt
) {
    public enum Type {
        REVIEW_CREATED
    }

    public enum ReviewType {
        RESTAURANT,
        SHIPPER
    }

    public static ReviewCreatedEvent restaurant(Long reviewId, Long orderId) {
        return new ReviewCreatedEvent(Type.REVIEW_CREATED, ReviewType.RESTAURANT,
                reviewId, orderId, LocalDateTime.now());
    }

    public static ReviewCreatedEvent shipper(Long reviewId, Long orderId) {
        return new ReviewCreatedEvent(Type.REVIEW_CREATED, ReviewType.SHIPPER,
                reviewId, orderId, LocalDateTime.now());
    }
}
