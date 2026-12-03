import { useContext } from "react";
import { InterviewRecordingContext } from "./interviewRecording";

export function useInterviewRecording() {
  const context = useContext(InterviewRecordingContext);
  if (!context) {
    throw new Error(
      "useInterviewRecording must be used within InterviewRecordingProvider",
    );
  }
  return context;
}
