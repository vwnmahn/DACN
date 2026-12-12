package com.example.dacn.repository;

import com.example.dacn.entity.OrderReview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface OrderReviewRepository extends JpaRepository<OrderReview, Long> {
    @Override
    @EntityGraph(attributePaths = {"restaurant", "account", "order"})
    Page<OrderReview> findAll(Pageable pageable);

    Optional<OrderReview> findByOrderIdAndAccountId(Long orderId, Long accountId);
    boolean existsByOrderId(Long orderId);
    long countByRestaurantId(Long restaurantId);

    @Query("select avg(r.rating) from OrderReview r where r.restaurant.id = :restaurantId")
    Double averageRatingByRestaurantId(@Param("restaurantId") Long restaurantId);
}
