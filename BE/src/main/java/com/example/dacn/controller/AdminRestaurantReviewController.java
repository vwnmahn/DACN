package com.example.dacn.controller;

import com.example.dacn.dto.response.AdminRestaurantReviewResponse;
import com.example.dacn.dto.response.ApiResponse;
import com.example.dacn.dto.response.PageResponse;
import com.example.dacn.service.OrderReviewService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/restaurant-reviews")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminRestaurantReviewController {
    private final OrderReviewService reviewService;

    @GetMapping
    public ApiResponse<PageResponse<AdminRestaurantReviewResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.<PageResponse<AdminRestaurantReviewResponse>>builder()
                .code(1000).message("Lấy danh sách đánh giá nhà hàng thành công")
                .data(reviewService.listForAdmin(page, size)).build();
    }
}
