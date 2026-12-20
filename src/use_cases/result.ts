export type Result<Value> =
  | { ok: true; value: Value }
  | { ok: false; error: 'sign_in_required' | 'not_found' | 'invalid_input' | 'forbidden' | 'conflict'; message: string }
