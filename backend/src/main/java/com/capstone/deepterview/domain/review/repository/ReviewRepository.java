package com.capstone.deepterview.domain.review.repository;

import com.capstone.deepterview.domain.review.domain.Review;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Review r where r.id = ?1")
    Optional<Review> findForReaction(Long id);

    @Query("select r from Review r join fetch r.author where r.id = ?1")
    Optional<Review> findByIdWithAuthor(Long id);

    @Query(value = "select r from Review r join fetch r.author",
           countQuery = "select count(r) from Review r")
    Page<Review> findAllWithAuthor(Pageable pageable);
}
