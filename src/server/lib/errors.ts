export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "ALLERGEN_CONFLICT"
  | "DIET_CONFLICT"
  | "OVER_BUDGET"
  | "RESTAURANT_CLOSED"
  | "CART_HAS_OTHER_RESTAURANT"
  | "CART_EMPTY"
  | "INVALID_CONFIRMATION"
  | "CART_CHANGED"
  | "HIGH_VALUE_CONFIRMATION_REQUIRED"
  | "ORDER_NOT_CANCELLABLE"
  | "RATE_LIMITED"
  | "INTERNAL";

const HTTP_STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  ALLERGEN_CONFLICT: 422,
  DIET_CONFLICT: 422,
  OVER_BUDGET: 422,
  RESTAURANT_CLOSED: 409,
  CART_HAS_OTHER_RESTAURANT: 409,
  CART_EMPTY: 409,
  INVALID_CONFIRMATION: 409,
  CART_CHANGED: 409,
  HIGH_VALUE_CONFIRMATION_REQUIRED: 409,
  ORDER_NOT_CANCELLABLE: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

const HINT_BY_CODE: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "Check the parameter types and values and retry.",
  UNAUTHORIZED: "Provide a valid Bearer token or sign in.",
  NOT_FOUND: "Verify the ID belongs to the current user and exists.",
  ALLERGEN_CONFLICT: "Offer a safe alternative without that allergen.",
  DIET_CONFLICT: "Offer a dish that matches the user's diet.",
  OVER_BUDGET: "Suggest a cheaper dish or lower quantity.",
  RESTAURANT_CLOSED: "Search for another open restaurant.",
  CART_HAS_OTHER_RESTAURANT:
    "Ask the user if they want to replace the cart with the new restaurant.",
  CART_EMPTY: "Add at least one item before previewing an order.",
  INVALID_CONFIRMATION: "Call preview_order again to get a fresh confirmation_id.",
  CART_CHANGED: "Call preview_order again and confirm the updated order.",
  HIGH_VALUE_CONFIRMATION_REQUIRED:
    "Ask the user for a second explicit confirmation, then call place_order with the new confirmation_id.",
  ORDER_NOT_CANCELLABLE: "Inform the user the order can no longer be cancelled.",
  RATE_LIMITED: "Wait a moment and try again.",
  INTERNAL: "Retry shortly.",
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;
  public readonly status: number;

  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.details = details;
    this.status = HTTP_STATUS_BY_CODE[code];
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

export function toHttpResponse(err: unknown): Response {
  if (isAppError(err)) {
    return Response.json(
      {
        error: {
          code: err.code,
          message: err.message,
          details: err.details ?? {},
        },
      },
      { status: err.status }
    );
  }
  console.error(
    JSON.stringify({
      level: "error",
      msg: "Unhandled error",
      error: err instanceof Error ? err.message : String(err),
    })
  );
  return Response.json(
    {
      error: {
        code: "INTERNAL",
        message: "An unexpected error occurred.",
        details: {},
      },
    },
    { status: 500 }
  );
}

export function toMcpError(err: unknown): {
  isError: true;
  content: Array<{ type: "text"; text: string }>;
} {
  if (isAppError(err)) {
    const extra = err.details?.confirmation_id
      ? ` confirmation_id=${String(err.details.confirmation_id)}`
      : "";
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `${err.code}: ${err.message}${extra} ${HINT_BY_CODE[err.code]}`,
        },
      ],
    };
  }
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: `INTERNAL: An unexpected error occurred. ${HINT_BY_CODE.INTERNAL}`,
      },
    ],
  };
}
