package com.capstone.deepterview.domain.interview.repository;

import com.capstone.deepterview.domain.interview.domain.Question;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface QuestionRepository extends JpaRepository<Question, Long> {
	List<Question> findBySessionIdOrderByOrderNumAsc(Long sessionId);

	@Query("""
			SELECT q FROM Question q
			LEFT JOIN FETCH q.answer a
			LEFT JOIN FETCH a.speechAnalysis
			LEFT JOIN FETCH a.starAnalysis
			LEFT JOIN FETCH a.nonverbalAnalysis
			LEFT JOIN FETCH a.llmFeedback
			WHERE q.session.id = :sessionId
			ORDER BY q.orderNum ASC
			""")
	List<Question> findBySessionIdWithAnswerOrderByOrderNumAsc(@Param("sessionId") Long sessionId);

	@Query("SELECT q FROM Question q JOIN FETCH q.session s JOIN FETCH s.user WHERE q.id = :id")
	Optional<Question> findByIdWithSessionUser(@Param("id") Long id);

	int countBySessionId(Long sessionId);

	@Query(value = "SELECT q.content FROM question q INNER JOIN interview_session s ON q.session_id = s.id WHERE s.user_id = :userId AND s.job_category_id = :jobCategoryId ORDER BY q.created_at DESC LIMIT :limit", nativeQuery = true)
	List<String> findAllRecentQuestionContentsByUserAndJobCategory(@Param("userId") Long userId,
			@Param("jobCategoryId") Long jobCategoryId, @Param("limit") int limit);

	@Query(value = "SELECT DISTINCT q.bank_question_id FROM question q INNER JOIN interview_session s ON q.session_id = s.id WHERE s.user_id = :userId AND s.job_category_id = :jobCategoryId AND q.bank_question_id IS NOT NULL", nativeQuery = true)
	List<Long> findSeenBankQuestionIdsByUserAndJobCategory(@Param("userId") Long userId,
			@Param("jobCategoryId") Long jobCategoryId);
}

