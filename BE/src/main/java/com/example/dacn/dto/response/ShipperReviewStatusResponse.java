package com.example.dacn.dto.response;

public record ShipperReviewStatusResponse(
        boolean eligible,
        boolean reviewed,
        ShipperReviewResponse review
) {}
