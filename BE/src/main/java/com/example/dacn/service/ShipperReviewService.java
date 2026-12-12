package com.example.dacn.service;

import com.example.dacn.dto.request.ShipperReviewRequest;
import com.example.dacn.dto.response.*;
import com.example.dacn.entity.*;
import com.example.dacn.exception.AppException;
import com.example.dacn.exception.ErrorCode;
import com.example.dacn.event.ReviewCreatedEvent;
import com.example.dacn.repository.OrderRepository;
import com.example.dacn.repository.ShipperReviewRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ShipperReviewService {
    private final ShipperReviewRepository reviewRepository;
    private final OrderRepository orderRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(readOnly = true)
    public ShipperReviewStatusResponse status(Long orderId) {
        Account account = currentAccount();
        Order order = requireOwnedOrder(orderId, account.getId());
        return reviewRepository.findByOrderIdAndAccountId(orderId, account.getId())
                .map(review -> new ShipperReviewStatusResponse(true, true, response(review)))
                .orElseGet(() -> new ShipperReviewStatusResponse(eligible(order), false, null));
    }

    @Transactional
    public ShipperReviewResponse create(Long orderId, ShipperReviewRequest request) {
        Account account = currentAccount();
        Order order = requireOwnedOrder(orderId, account.getId());
        if (order.getStatus() != OrderStatus.COMPLETED) {
            throw new AppException(ErrorCode.SHIPPER_REVIEW_NOT_ALLOWED);
        }
        if (order.getShipper() == null) {
            throw new AppException(ErrorCode.SHIPPER_REVIEW_SHIPPER_MISSING);
        }
        if (reviewRepository.existsByOrderId(orderId)) {
            throw new AppException(ErrorCode.SHIPPER_ALREADY_REVIEWED);
        }
        String comment = request.comment() == null || request.comment().isBlank()
                ? null : request.comment().trim();
        ShipperReview review = reviewRepository.save(ShipperReview.builder()
                .order(order)
                .account(account)
                .shipper(order.getShipper())
                .rating(request.rating())
                .comment(comment)
                .build());
        eventPublisher.publishEvent(ReviewCreatedEvent.shipper(review.getId(), order.getId()));
        return response(review);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminShipperReviewResponse> listForAdmin(int page, int size) {
        var pageable = PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, 100)),
                Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        return PageResponse.from(reviewRepository.findAll(pageable).map(review ->
                new AdminShipperReviewResponse(review.getId(), review.getShipper().getId(),
                        review.getShipper().getFullName(), review.getAccount().getUsername(),
                        review.getOrder().getId(), review.getRating(), review.getComment(),
                        review.getCreatedAt())));
    }

    private boolean eligible(Order order) {
        return order.getStatus() == OrderStatus.COMPLETED && order.getShipper() != null;
    }

    private Order requireOwnedOrder(Long orderId, Long accountId) {
        return orderRepository.findByIdAndAccountId(orderId, accountId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND));
    }

    private ShipperReviewResponse response(ShipperReview review) {
        return new ShipperReviewResponse(review.getId(), review.getOrder().getId(),
                review.getShipper().getId(), review.getShipper().getFullName(), review.getRating(),
                review.getComment(), review.getCreatedAt());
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
