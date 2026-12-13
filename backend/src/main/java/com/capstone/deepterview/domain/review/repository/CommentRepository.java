package com.capstone.deepterview.domain.review.repository;

import com.capstone.deepterview.domain.review.domain.Comment;
import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface CommentRepository extends JpaRepository<Comment, Long> {

    interface CommentCount {
        Long getReviewId();
        long getTotal();
    }

    @Query("""
            select c.review.id as reviewId, count(c) as total from Comment c
            where c.parent is null and c.review.id in ?1 group by c.review.id
            """)
    List<CommentCount> countByReviewIds(List<Long> reviewIds);

    @Query("""
            select c from Comment c
            join fetch c.author
            left join fetch c.parent
            where c.review.id = ?1
            order by c.createdAt asc
            """)
    List<Comment> findByReviewIdOrderByCreatedAtAsc(Long reviewId);
}
