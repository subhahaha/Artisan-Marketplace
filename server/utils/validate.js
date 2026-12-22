import { HttpError } from "./httpError.js";

// Checks request data against a Zod schema. Returns the cleaned data, or
// throws a 400 listing every field that was wrong.
export function parse(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    throw new HttpError(
      400,
      "Validation failed",
      result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }))
    );
  }
  return result.data;
}