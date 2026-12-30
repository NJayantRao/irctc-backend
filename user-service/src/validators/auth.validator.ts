import { z } from "zod";
import { ValidationError } from "../utils/api-error.js";
import { normalizeEmail } from "../utils/email.js";

const emailSchema = z
  .string({ error: "Email is required" })
  .trim()
  .min(1, "Email is required")
  .toLowerCase()
  .pipe(z.email("Invalid email address"));

const nameSchema = (field: string) =>
  z
    .string({ error: `${field} is required` })
    .trim()
    .min(1, `${field} is required`)
    .max(255, `${field} must be at most 255 characters long`);

// bcrypt only uses the first 72 bytes of a password
const passwordSchema = z
  .string({ error: "Password is required" })
  .min(8, "Password must be at least 8 characters long")
  .max(72, "Password must be at most 72 characters long")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/\d/, "Password must contain at least one number");

export const signupSchema = z
  .object({
    firstName: nameSchema("First name"),
    lastName: nameSchema("Last name"),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z
      .string({ error: "Confirm password is required" })
      .min(1, "Confirm password is required"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type SignupInput = z.infer<typeof signupSchema>;
export type SignupInputRaw = z.input<typeof signupSchema>;

export const sendOtpSchema = z.object({
  email: emailSchema,
});

export type SendOtpInput = z.infer<typeof sendOtpSchema>;

export const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: z
    .string({ error: "OTP is required" })
    .trim()
    .regex(/^\d{6}$/, "OTP must contain exactly 6 numeric digits"),
});

export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required")
    .max(72, "Password must be at most 72 characters long"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    otp: z
      .string({ error: "OTP is required" })
      .trim()
      .regex(/^\d{6}$/, "OTP must contain exactly 6 numeric digits"),
    password: passwordSchema,
    confirmPassword: z
      .string({ error: "Confirm password is required" })
      .min(1, "Confirm password is required"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

const formatZodError = (error: z.ZodError): string => {
  const issue = error.issues[0];
  const path = issue?.path.join(".");
  return path
    ? `Validation failed for ${path}: ${issue?.message ?? "invalid value"}`
    : (issue?.message ?? "Validation failed");
};

export const parseSignupInput = (input: unknown): SignupInput => {
  const result = signupSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(formatZodError(result.error), "VALIDATION_ERROR");
  }
  return result.data;
};

export const parseSendOtpInput = (input: unknown): SendOtpInput => {
  const result = sendOtpSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(formatZodError(result.error), "VALIDATION_ERROR");
  }
  return result.data;
};

export const parseVerifyOtpInput = (input: unknown): VerifyOtpInput => {
  const result = verifyOtpSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(formatZodError(result.error), "VALIDATION_ERROR");
  }
  return result.data;
};

export const parseLoginInput = (input: unknown): LoginInput => {
  const result = loginSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(formatZodError(result.error), "VALIDATION_ERROR");
  }
  return result.data;
};

export const parseForgotPasswordInput = (
  input: unknown,
): ForgotPasswordInput => {
  const result = forgotPasswordSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(formatZodError(result.error), "VALIDATION_ERROR");
  }
  return result.data;
};

export const parseResetPasswordInput = (input: unknown): ResetPasswordInput => {
  const result = resetPasswordSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(formatZodError(result.error), "VALIDATION_ERROR");
  }
  return result.data;
};

export { normalizeEmail };
