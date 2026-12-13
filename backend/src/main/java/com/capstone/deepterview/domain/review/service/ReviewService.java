package com.capstone.deepterview.domain.review.service;

import com.capstone.deepterview.domain.member.domain.User;
import com.capstone.deepterview.domain.member.repository.UserRepository;
import com.capstone.deepterview.domain.notification.domain.NotificationType;
import com.capstone.deepterview.domain.notification.service.NotificationService;
import com.capstone.deepterview.domain.review.domain.Comment;
import com.capstone.deepterview.domain.review.domain.Emoji;
import com.capstone.deepterview.domain.review.domain.Reaction;
import com.capstone.deepterview.domain.review.domain.ReactionTargetType;
import com.capstone.deepterview.domain.review.domain.Review;
import com.capstone.deepterview.domain.review.dto.request.CreateCommentRequest;
import com.capstone.deepterview.domain.review.dto.request.CreateReviewRequest;
import com.capstone.deepterview.domain.review.dto.request.ToggleReactionRequest;
import com.capstone.deepterview.domain.review.dto.response.CommentResponse;
import com.capstone.deepterview.domain.review.dto.response.ReactionSummary;
import com.capstone.deepterview.domain.review.dto.response.ReviewDetailResponse;
import com.capstone.deepterview.domain.review.dto.response.ReviewListResponse;
import com.capstone.deepterview.domain.review.repository.CommentRepository;
import com.capstone.deepterview.domain.review.repository.ReactionRepository;
import com.capstone.deepterview.domain.review.repository.ReviewRepository;
import com.capstone.deepterview.global.exception.CustomException;
import com.capstone.deepterview.global.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ReviewService {

    private final ReviewRepository reviewRepository;
    private final CommentRepository commentRepository;
    private final ReactionRepository reactionRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public Page<ReviewListResponse> getReviews(Pageable pageable) {
        Page<Review> reviews = reviewRepository.findAllWithAuthor(pageable);
        List<Long> ids = reviews.stream().map(Review::getId).toList();
        Map<Long, Integer> comments = new HashMap<>();
        Map<Long, Map<String, Long>> reactions = new HashMap<>();
        if (!ids.isEmpty()) {
            for (var row : commentRepository.countByReviewIds(ids)) {
                comments.put(row.getReviewId(), Math.toIntExact(row.getTotal()));
            }
            for (var row : reactionRepository.countByTargets(ReactionTargetType.REVIEW, ids)) {
                reactions.computeIfAbsent(row.getTargetId(), key -> new HashMap<>())
                        .put(row.getEmoji().name(), row.getTotal());
            }
        }
        return reviews.map(review -> ReviewListResponse.of(review,
                comments.getOrDefault(review.getId(), 0), reactions.getOrDefault(review.getId(), Map.of())));
    }

    @Transactional(readOnly = true)
    public ReviewDetailResponse getReview(Long reviewId, Long currentUserId) {
        Review review = reviewRepository.findByIdWithAuthor(reviewId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "후기를 찾을 수 없습니다."));

        List<Comment> allComments = commentRepository.findByReviewIdOrderByCreatedAtAsc(reviewId);

        Map<Long, List<Comment>> childrenMap = allComments.stream()
                .filter(c -> c.getParent() != null)
                .collect(Collectors.groupingBy(c -> c.getParent().getId()));

        List<Comment> topComments = allComments.stream()
                .filter(c -> c.getParent() == null)
                .toList();

        List<Long> allCommentIds = allComments.stream().map(Comment::getId).toList();
        List<Reaction> allCommentReactions = allCommentIds.isEmpty()
                ? List.of()
                : reactionRepository.findByTargetTypeAndTargetIdIn(ReactionTargetType.COMMENT, allCommentIds);
        Map<Long, Map<String, Long>> commentReactions = groupReactionsByTarget(allCommentReactions);
        Map<Long, String> commentMyReactions = extractMyReactionsByTarget(allCommentReactions, currentUserId);

        List<CommentResponse> commentResponses = topComments.stream()
                .map(c -> toCommentTree(c, childrenMap, commentReactions, commentMyReactions))
                .toList();

        ReactionSummary reviewReactions = loadReactionSummary(ReactionTargetType.REVIEW, reviewId, currentUserId);

        return ReviewDetailResponse.of(review, commentResponses, reviewReactions.counts(), reviewReactions.myReaction());
    }

    @Transactional
    public ReviewDetailResponse createReview(Long userId, CreateReviewRequest request) {
        User author = userRepository.findById(userId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        Review review = Review.of(author, request.content());
        reviewRepository.save(review);
        return ReviewDetailResponse.of(review, List.of(), Map.of(), null);
    }

    @Transactional
    public void deleteReview(Long userId, Long reviewId) {
        Review review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "후기를 찾을 수 없습니다."));
        if (!review.getAuthor().getId().equals(userId)) {
            throw new CustomException(ErrorCode.FORBIDDEN, "자신의 후기만 삭제할 수 있습니다.");
        }
        review.softDelete(LocalDateTime.now());
    }

    @Transactional
    public CommentResponse createComment(Long userId, Long reviewId, CreateCommentRequest request) {
        User author = userRepository.findById(userId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        Review review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "후기를 찾을 수 없습니다."));
        Comment comment = Comment.of(review, author, request.content());
        commentRepository.save(comment);
        notificationService.notifyCommentCreated(comment);
        notificationService.notifyMentions(request.content(), author, "REVIEW", reviewId);
        return CommentResponse.of(comment, List.of(), Map.of(), null);
    }

    @Transactional
    public CommentResponse createReply(Long userId, Long reviewId, Long parentId, CreateCommentRequest request) {
        User author = userRepository.findById(userId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        Review review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "후기를 찾을 수 없습니다."));
        Comment parent = commentRepository.findById(parentId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "댓글을 찾을 수 없습니다."));
        if (!parent.getReview().getId().equals(reviewId)) {
            throw new CustomException(ErrorCode.VALIDATION_ERROR, "해당 게시글의 댓글이 아닙니다.");
        }

        Comment actualParent = parent;
        String content = request.content();
        if (parent.getParent() != null) {
            actualParent = parent.getParent();
        }

        Comment reply = Comment.ofReply(review, author, actualParent, content);
        commentRepository.save(reply);
        notificationService.notifyReplyCreated(reply);
        notificationService.notifyMentions(request.content(), author, "REVIEW", reviewId);
        return CommentResponse.of(reply, List.of(), Map.of(), null);
    }

    @Transactional
    public void deleteComment(Long userId, Long reviewId, Long commentId) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "댓글을 찾을 수 없습니다."));
        if (!comment.getReview().getId().equals(reviewId)) {
            throw new CustomException(ErrorCode.VALIDATION_ERROR, "해당 게시글의 댓글이 아닙니다.");
        }
        if (!comment.getAuthor().getId().equals(userId)) {
            throw new CustomException(ErrorCode.FORBIDDEN, "자신의 댓글만 삭제할 수 있습니다.");
        }
        softDeleteCommentTree(comment, LocalDateTime.now());
    }

    @Transactional
    public ReactionSummary toggleReviewReaction(Long userId, Long reviewId, ToggleReactionRequest request) {
        return toggleReactionInternal(userId, ReactionTargetType.REVIEW, reviewId, reviewId, request);
    }

    @Transactional
    public ReactionSummary toggleCommentReaction(Long userId, Long reviewId, Long commentId, ToggleReactionRequest request) {
        return toggleReactionInternal(userId, ReactionTargetType.COMMENT, commentId, reviewId, request);
    }

    private ReactionSummary toggleReactionInternal(Long userId, ReactionTargetType targetType, Long targetId,
                                                   Long expectedReviewId, ToggleReactionRequest request) {
        // Lock before the first consistent read so concurrent toggles see the latest group.
        Review review = reviewRepository.findForReaction(expectedReviewId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "후기를 찾을 수 없습니다."));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        Emoji emoji;
        try {
            emoji = Emoji.valueOf(request.emoji().trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new CustomException(ErrorCode.VALIDATION_ERROR, "유효하지 않은 이모지입니다.");
        }

        Long contentOwnerId;
        String referenceName;
        NotificationType notificationType;
        Long notificationReviewId;
        if (targetType == ReactionTargetType.REVIEW) {
            contentOwnerId = review.getAuthor().getId();
            referenceName = "게시글";
            notificationType = NotificationType.REVIEW_REACTION;
            notificationReviewId = targetId;
        } else {
            Comment comment = commentRepository.findById(targetId)
                    .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "댓글을 찾을 수 없습니다."));
            if (!comment.getReview().getId().equals(expectedReviewId)) {
                throw new CustomException(ErrorCode.VALIDATION_ERROR, "해당 게시글의 댓글이 아닙니다.");
            }
            contentOwnerId = comment.getAuthor().getId();
            referenceName = "댓글";
            notificationType = NotificationType.COMMENT_REACTION;
            notificationReviewId = comment.getReview().getId();
        }

        var existing = reactionRepository.findByUserIdAndTargetTypeAndTargetId(userId, targetType, targetId);
        boolean removed = false;
        if (existing.isPresent()) {
            Reaction reaction = existing.get();
            if (reaction.getEmoji() == emoji) {
                reactionRepository.delete(reaction);
                removed = true;
            } else {
                reaction.changeEmoji(emoji);
            }
        } else {
            Reaction reaction = Reaction.of(user, targetType, targetId, emoji);
            reactionRepository.save(reaction);
        }

        List<Reaction> reactions = reactionRepository.findByTargetTypeAndTargetIdOrderByIdDesc(targetType, targetId);
        if (!userId.equals(contentOwnerId)) {
            List<Long> actors = targetType == ReactionTargetType.REVIEW
                    ? reactions.stream().map(r -> r.getUser().getId()).filter(id -> !id.equals(contentOwnerId)).distinct().toList()
                    : reactionRepository.findCommentActors(notificationReviewId, contentOwnerId);
            notificationService.notifyReactionToggled(user, contentOwnerId, referenceName,
                    notificationType, notificationReviewId, actors, removed);
        }
        return ReactionSummary.of(reactions, userId);
    }

    private void softDeleteCommentTree(Comment comment, LocalDateTime deletedAt) {
        if (comment.getDeletedAt() == null) {
            comment.softDelete(deletedAt);
        }
        for (Comment reply : comment.getReplies()) {
            softDeleteCommentTree(reply, deletedAt);
        }
    }

    private ReactionSummary loadReactionSummary(ReactionTargetType targetType, Long targetId, Long currentUserId) {
        List<Reaction> reactions = reactionRepository.findByTargetTypeAndTargetId(targetType, targetId);
        return ReactionSummary.of(reactions, currentUserId);
    }

    private Map<Long, Map<String, Long>> groupReactionsByTarget(List<Reaction> reactions) {
        if (reactions.isEmpty()) return Map.of();
        return reactions.stream()
                .collect(Collectors.groupingBy(
                        Reaction::getTargetId,
                        Collectors.groupingBy(r -> r.getEmoji().name(), Collectors.counting())
                ));
    }

    private Map<Long, String> extractMyReactionsByTarget(List<Reaction> reactions, Long currentUserId) {
        if (currentUserId == null || reactions.isEmpty()) return Map.of();
        return reactions.stream()
                .filter(r -> r.getUser().getId().equals(currentUserId))
                .collect(Collectors.toMap(Reaction::getTargetId, r -> r.getEmoji().name(), (a, b) -> b));
    }

    private CommentResponse toCommentTree(Comment comment, Map<Long, List<Comment>> childrenMap,
                                           Map<Long, Map<String, Long>> reactionsMap,
                                           Map<Long, String> myReactions) {
        List<Comment> descendants = new ArrayList<>();
        collectDescendants(comment.getId(), childrenMap, descendants);
        List<CommentResponse> flatReplies = descendants.stream()
                .map(child -> CommentResponse.of(child, List.of(),
                        reactionsMap.getOrDefault(child.getId(), Map.of()),
                        myReactions.getOrDefault(child.getId(), null)))
                .toList();
        return CommentResponse.of(comment, flatReplies,
                reactionsMap.getOrDefault(comment.getId(), Map.of()),
                myReactions.getOrDefault(comment.getId(), null));
    }

    private void collectDescendants(Long parentId, Map<Long, List<Comment>> childrenMap, List<Comment> result) {
        List<Comment> children = childrenMap.getOrDefault(parentId, List.of());
        for (Comment child : children) {
            result.add(child);
            collectDescendants(child.getId(), childrenMap, result);
        }
    }
}
