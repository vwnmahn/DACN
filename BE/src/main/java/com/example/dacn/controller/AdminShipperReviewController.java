package com.example.dacn.controller;

import com.example.dacn.dto.response.AdminShipperReviewResponse;
import com.example.dacn.dto.response.ApiResponse;
import com.example.dacn.dto.response.PageResponse;
import com.example.dacn.service.ShipperReviewService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/shipper-reviews")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminShipperReviewController {
    private final ShipperReviewService reviewService;

    @GetMapping
    public ApiResponse<PageResponse<AdminShipperReviewResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.<PageResponse<AdminShipperReviewResponse>>builder()
                .code(1000).message("Lấy danh sách đánh giá shipper thành công")
                .data(reviewService.listForAdmin(page, size)).build();
    }
}
