package com.capstone.deepterview.domain.answer.repository;

import com.capstone.deepterview.domain.answer.domain.Answer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AnswerRepository extends JpaRepository<Answer, Long> {

	boolean existsByQuestion_Id(Long questionId);

	@Query("SELECT a FROM Answer a JOIN FETCH a.question q JOIN FETCH q.session s JOIN FETCH s.user WHERE a.id = :id")
	Optional<Answer> findByIdWithQuestionSessionUser(@Param("id") Long id);

	@Query("SELECT COUNT(a) FROM Answer a JOIN a.question q WHERE q.session.id = :sessionId")
	long countBySessionId(@Param("sessionId") Long sessionId);

	@Query("SELECT COUNT(a) FROM Answer a JOIN a.question q WHERE q.session.id = :sessionId AND a.speechAnalysis IS NOT NULL")
	long countSpeechAnalyzedBySessionId(@Param("sessionId") Long sessionId);

	@Query("SELECT COUNT(a) FROM Answer a JOIN a.question q WHERE q.session.id = :sessionId AND a.nonverbalAnalysis IS NOT NULL")
	long countNonverbalAnalyzedBySessionId(@Param("sessionId") Long sessionId);

	@Query("SELECT COUNT(a) FROM Answer a JOIN a.question q WHERE q.session.id = :sessionId AND a.starAnalysis IS NOT NULL")
	long countStarAnalyzedBySessionId(@Param("sessionId") Long sessionId);

	@Query("SELECT COUNT(a) FROM Answer a JOIN a.question q WHERE q.session.id = :sessionId AND a.llmFeedback IS NOT NULL")
	long countLlmFeedbackDoneBySessionId(@Param("sessionId") Long sessionId);

	@Query("""
			SELECT a FROM Answer a
			JOIN FETCH a.question q
			WHERE q.session.id = :sessionId
			ORDER BY q.orderNum ASC
			""")
	List<Answer> findBySessionIdWithQuestionOrderByOrderNum(@Param("sessionId") Long sessionId);

}
