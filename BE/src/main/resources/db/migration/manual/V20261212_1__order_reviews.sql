CREATE TABLE order_reviews (
    id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    account_id BIGINT NOT NULL,
    restaurant_id BIGINT NOT NULL,
    rating INT NOT NULL,
    note VARCHAR(1000) NULL,
    created_at DATETIME(6) NULL,
    updated_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_order_review_order UNIQUE (order_id),
    CONSTRAINT fk_order_review_order FOREIGN KEY (order_id) REFERENCES orders(id),
    CONSTRAINT fk_order_review_account FOREIGN KEY (account_id) REFERENCES Account(id),
    CONSTRAINT fk_order_review_restaurant FOREIGN KEY (restaurant_id) REFERENCES Restaurant(id),
    CONSTRAINT chk_order_review_rating CHECK (rating BETWEEN 1 AND 5),
    INDEX idx_order_review_restaurant (restaurant_id),
    INDEX idx_order_review_account (account_id)
);
