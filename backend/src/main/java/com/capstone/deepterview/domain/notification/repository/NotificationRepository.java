package com.capstone.deepterview.domain.notification.repository;

import com.capstone.deepterview.domain.notification.domain.Notification;
import com.capstone.deepterview.domain.notification.domain.NotificationType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;

import java.util.List;


public interface NotificationRepository extends JpaRepository<Notification, Long> {

    @EntityGraph(attributePaths = "actor")
    List<Notification> findByRecipientIdAndDeletedAtIsNullOrderByCreatedAtDesc(Long recipientId);

    long countByRecipientIdAndIsReadFalseAndDeletedAtIsNull(Long recipientId);

    List<Notification> findByRecipientIdAndTypeAndReferenceTypeAndReferenceIdOrderByIdDesc(
            Long recipientId, NotificationType type, String referenceType, Long referenceId
    );
}
