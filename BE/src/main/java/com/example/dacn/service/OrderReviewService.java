package com.example.dacn.service;

import com.example.dacn.dto.request.OrderReviewRequest;
import com.example.dacn.dto.response.AdminRestaurantReviewResponse;
import com.example.dacn.dto.response.PageResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import com.example.dacn.dto.response.OrderReviewResponse;
import com.example.dacn.dto.response.OrderReviewStatusResponse;
import com.example.dacn.entity.*;
import com.example.dacn.exception.AppException;
import com.example.dacn.exception.ErrorCode;
import com.example.dacn.event.ReviewCreatedEvent;
import com.example.dacn.repository.OrderRepository;
import com.example.dacn.repository.OrderReviewRepository;
import com.example.dacn.repository.RestaurantRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OrderReviewService {
    private final OrderReviewRepository reviewRepository;
    private final OrderRepository orderRepository;
    private final RestaurantRepository restaurantRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(readOnly = true)
    public OrderReviewStatusResponse status(Long orderId) {
        Account account = currentAccount();
        requireOwnedOrder(orderId, account.getId());
        return reviewRepository.findByOrderIdAndAccountId(orderId, account.getId())
                .map(review -> new OrderReviewStatusResponse(true, response(review)))
                .orElseGet(() -> new OrderReviewStatusResponse(false, null));
    }

    @Transactional
    public OrderReviewResponse create(Long orderId, OrderReviewRequest request) {
        Account account = currentAccount();
        Order order = requireOwnedOrder(orderId, account.getId());
        if (order.getStatus() != OrderStatus.COMPLETED) {
            throw new AppException(ErrorCode.ORDER_REVIEW_NOT_ALLOWED);
        }
        if (reviewRepository.existsByOrderId(orderId)) {
            throw new AppException(ErrorCode.ORDER_ALREADY_REVIEWED);
        }
        String note = request.note() == null || request.note().isBlank()
                ? null : request.note().trim();
        OrderReview review = reviewRepository.saveAndFlush(OrderReview.builder()
                .order(order)
                .account(account)
                .restaurant(order.getRestaurant())
                .rating(request.rating())
                .note(note)
                .build());

        Long restaurantId = order.getRestaurant().getId();
        Restaurant restaurant = order.getRestaurant();
        restaurant.setReviewCount(Math.toIntExact(reviewRepository.countByRestaurantId(restaurantId)));
        restaurant.setAverageRating(reviewRepository.averageRatingByRestaurantId(restaurantId));
        restaurantRepository.save(restaurant);
        eventPublisher.publishEvent(ReviewCreatedEvent.restaurant(review.getId(), order.getId()));
        return response(review);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasRole('ADMIN')")
    public PageResponse<AdminRestaurantReviewResponse> listForAdmin(int page, int size) {
        var pageable = PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, 100)),
                Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        return PageResponse.from(reviewRepository.findAll(pageable).map(review ->
                new AdminRestaurantReviewResponse(review.getId(), review.getRestaurant().getName(),
                        review.getAccount().getUsername(), review.getOrder().getId(),
                        review.getRating(), review.getNote(), review.getCreatedAt())));
    }

    private Order requireOwnedOrder(Long orderId, Long accountId) {
        return orderRepository.findByIdAndAccountId(orderId, accountId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND));
    }

    private OrderReviewResponse response(OrderReview review) {
        return new OrderReviewResponse(review.getId(), review.getOrder().getId(), review.getRating(),
                review.getNote(), review.getCreatedAt());
    }

    private Account currentAccount() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof Account account)) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return account;
    }
}
