"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export async function toggleComplete(form: FormData) {
  const user = await requireUser();
  const p = z.object({ lesson_id: z.string().uuid(), done: z.enum(["true", "false"]) }).parse(Object.fromEntries(form.entries()));
  const supabase = await createClient();
  if (p.done === "true") await supabase.from("lesson_progress").upsert({ user_id: user.id, lesson_id: p.lesson_id });
  else await supabase.from("lesson_progress").delete().eq("lesson_id", p.lesson_id).eq("user_id", user.id);
  revalidatePath("/app/academy", "layout");
  revalidatePath("/app/progress");
}

export type QuizResult = {
  score: number; total: number; pass_pct: number; passed: boolean;
  results: { question_id: string; correct: boolean; correct_index: number; chosen_index: number; explanation: string }[];
} | { error: string };

export async function submitQuiz(quizId: string, answers: number[]): Promise<QuizResult> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_quiz_attempt", { p_quiz: z.string().uuid().parse(quizId), p_answers: answers });
  if (error) return { error: error.message.includes("answer every") ? "Har sawal ka jawab dein." : "Quiz submit nahi hua." };
  revalidatePath("/app/progress");
  return data as QuizResult;
}
