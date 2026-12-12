package com.example.dacn.entity;

import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.SuperBuilder;

@Entity
@Table(name = "shipper_reviews", uniqueConstraints = {
        @UniqueConstraint(name = "uk_shipper_review_order", columnNames = "order_id")
}, indexes = {
        @Index(name = "idx_shipper_review_shipper", columnList = "shipper_id"),
        @Index(name = "idx_shipper_review_account", columnList = "account_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@SuperBuilder
public class ShipperReview extends BaseEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_shipper_review_order"))
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_shipper_review_account"))
    private Account account;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "shipper_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_shipper_review_shipper"))
    private RestaurantEmployee shipper;

    @Column(nullable = false)
    private Integer rating;

    @Column(length = 1000)
    private String comment;
}
