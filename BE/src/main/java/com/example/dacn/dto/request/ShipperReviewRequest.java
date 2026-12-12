package com.example.dacn.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ShipperReviewRequest(
        @NotNull(message = "Vui lòng chọn số sao đánh giá shipper")
        @Min(value = 1, message = "Đánh giá tối thiểu là 1 sao")
        @Max(value = 5, message = "Đánh giá tối đa là 5 sao")
        Integer rating,
        @Size(max = 1000, message = "Nhận xét tối đa 1000 ký tự")
        String comment
) {}
