import { z } from "zod";

export const jsonBodyBytes = 100 * 1024;
// Check size before trimming so padded messages still count toward the limit.
export const question = z.string().max(1000, "Keep the question within 1,000 characters.").trim().min(1, "Question is required");
export const followUp = z.string().max(2000, "Keep the message within 2,000 characters.").trim().min(1, "Message is required");
