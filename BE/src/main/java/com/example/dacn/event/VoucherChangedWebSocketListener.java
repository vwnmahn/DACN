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
public class VoucherChangedWebSocketListener {
    private final SimpMessagingTemplate messagingTemplate;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(VoucherChangedEvent event) {
        try {
            messagingTemplate.convertAndSend("/topic/admin/vouchers", event);
            if (event.accountId() == null) {
                messagingTemplate.convertAndSend("/topic/users/vouchers", event);
            } else {
                messagingTemplate.convertAndSend("/topic/accounts/" + event.accountId() + "/vouchers", event);
            }
        } catch (RuntimeException exception) {
            log.error("Không thể phát realtime cho voucher {} sau khi transaction commit", event.voucherId(), exception);
        }
    }
}
