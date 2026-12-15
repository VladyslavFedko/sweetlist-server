import { z } from 'zod';

export const syncSessionBody = z.object({
  /** The `session_id` Stripe appends to the success URL (`cs_test_...` / `cs_live_...`). */
  sessionId: z.string().trim().min(1).max(255),
});
