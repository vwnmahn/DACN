package com.example.dacn.repository;

import com.example.dacn.entity.ShipperReview;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ShipperReviewRepository extends JpaRepository<ShipperReview, Long> {
    Optional<ShipperReview> findByOrderIdAndAccountId(Long orderId, Long accountId);
    boolean existsByOrderId(Long orderId);
}
