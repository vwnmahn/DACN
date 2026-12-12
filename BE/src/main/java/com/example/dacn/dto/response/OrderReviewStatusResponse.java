package com.example.dacn.dto.response;

public record OrderReviewStatusResponse(
        boolean reviewed,
        OrderReviewResponse review
) {}
