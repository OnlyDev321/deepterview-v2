package com.capstone.deepterview.domain.review.repository;

import com.capstone.deepterview.domain.review.domain.Emoji;
import com.capstone.deepterview.domain.review.domain.Reaction;
import com.capstone.deepterview.domain.review.domain.ReactionTargetType;
import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;

public interface ReactionRepository extends JpaRepository<Reaction, Long> {

    interface EmojiCount {
        Long getTargetId();
        Emoji getEmoji();
        long getTotal();
    }

    @Query("""
            select r.targetId as targetId, r.emoji as emoji, count(r) as total from Reaction r
            where r.targetType = ?1 and r.targetId in ?2 group by r.targetId, r.emoji
            """)
    List<EmojiCount> countByTargets(ReactionTargetType type, List<Long> targetIds);

    // One notification groups reactions to all of this recipient's comments on the review.
    @Query("""
            select r.user.id from Reaction r, Comment c
            where r.targetType = com.capstone.deepterview.domain.review.domain.ReactionTargetType.COMMENT
              and c.id = r.targetId and c.review.id = ?1 and c.author.id = ?2 and r.user.id <> ?2
            group by r.user.id order by max(r.id) desc
            """)
    List<Long> findCommentActors(Long reviewId, Long ownerId);

    Optional<Reaction> findByUserIdAndTargetTypeAndTargetId(Long userId, ReactionTargetType targetType, Long targetId);

    List<Reaction> findByTargetTypeAndTargetId(ReactionTargetType targetType, Long targetId);

    List<Reaction> findByTargetTypeAndTargetIdOrderByIdDesc(ReactionTargetType targetType, Long targetId);

    List<Reaction> findByTargetTypeAndTargetIdIn(ReactionTargetType targetType, List<Long> targetIds);
}
