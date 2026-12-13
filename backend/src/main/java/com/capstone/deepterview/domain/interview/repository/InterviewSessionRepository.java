package com.capstone.deepterview.domain.interview.repository;

import com.capstone.deepterview.domain.interview.domain.InterviewSession;
import com.capstone.deepterview.domain.interview.domain.SessionStatus;
import com.capstone.deepterview.domain.interview.dto.response.SessionListItemResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface InterviewSessionRepository extends JpaRepository<InterviewSession, Long> {

	String FILTERS = """
			WHERE s.user.id = :userId
			  AND (:status IS NULL OR s.status = :status)
			  AND (:jobCategoryId IS NULL OR s.jobCategory.id = :jobCategoryId)
			  AND (:cutoff IS NULL OR s.createdAt >= :cutoff)
			""";

	@Query(value = """
			SELECT new com.capstone.deepterview.domain.interview.dto.response.SessionListItemResponse(
			    s.id, s.jobTitle, s.sessionType, s.status, r.overallScore, r.grade,
			    s.createdAt, s.startedAt, s.endedAt)
			FROM InterviewSession s LEFT JOIN s.feedbackReport r
			""" + FILTERS, countQuery = "SELECT count(s) FROM InterviewSession s " + FILTERS)
	Page<SessionListItemResponse> findByUserIdWithFilters(@Param("userId") Long userId,
			@Param("status") SessionStatus status,
			@Param("jobCategoryId") Long jobCategoryId,
			@Param("cutoff") LocalDateTime cutoff,
			Pageable pageable);

	@EntityGraph(attributePaths = {"jobCategory"})
	Optional<InterviewSession> findByIdAndUserId(Long id, Long userId);

	@EntityGraph(attributePaths = {"jobCategory", "feedbackReport"})
	Optional<InterviewSession> findByShareTokenAndShareEnabledTrue(String shareToken);
}

