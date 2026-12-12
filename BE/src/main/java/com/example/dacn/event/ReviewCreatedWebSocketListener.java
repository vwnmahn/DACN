package com.example.dacn.event;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReviewCreatedWebSocketListener {
    private static final String ADMIN_REVIEWS_TOPIC = "/topic/admin/reviews";

    private final SimpMessagingTemplate messagingTemplate;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(ReviewCreatedEvent event) {
        try {
            messagingTemplate.convertAndSend(ADMIN_REVIEWS_TOPIC, event);
            log.info("[Review realtime] Published reviewType={} reviewId={} orderId={} destination={}",
                    event.reviewType(), event.reviewId(), event.orderId(), ADMIN_REVIEWS_TOPIC);
        } catch (RuntimeException exception) {
            log.error("Không thể phát realtime cho đánh giá {} sau khi transaction đã commit",
                    event.reviewId(), exception);
        }
    }
}
