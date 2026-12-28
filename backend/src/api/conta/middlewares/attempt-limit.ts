import { accountAttempts, attemptKey, type AttemptSubject } from '../../../modules/accounts/infrastructure/http/attempt-limit';

export default (config: { subject: AttemptSubject }) => async (ctx: any, next: () => Promise<unknown>) => {
  const key = attemptKey(ctx.path, config.subject, { body: ctx.request.body, userId: ctx.state.user?.id });
  if (key !== null && !accountAttempts.allow(key)) {
    ctx.status = 429;
    ctx.body = { error: { code: 'rate_limited' } };
    return;
  }
  return next();
};
