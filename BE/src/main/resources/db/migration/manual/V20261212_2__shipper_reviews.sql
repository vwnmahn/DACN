CREATE TABLE shipper_reviews (
    id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    account_id BIGINT NOT NULL,
    shipper_id BIGINT NOT NULL,
    rating INT NOT NULL,
    comment VARCHAR(1000) NULL,
    created_at DATETIME(6) NULL,
    updated_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_shipper_review_order UNIQUE (order_id),
    CONSTRAINT fk_shipper_review_order FOREIGN KEY (order_id) REFERENCES orders(id),
    CONSTRAINT fk_shipper_review_account FOREIGN KEY (account_id) REFERENCES Account(id),
    CONSTRAINT fk_shipper_review_shipper FOREIGN KEY (shipper_id) REFERENCES restaurant_employees(id),
    CONSTRAINT chk_shipper_review_rating CHECK (rating BETWEEN 1 AND 5),
    INDEX idx_shipper_review_shipper (shipper_id),
    INDEX idx_shipper_review_account (account_id)
);
